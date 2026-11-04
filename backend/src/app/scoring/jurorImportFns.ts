import { z } from "zod";
import {
  DomainError,
  normalizeLogtoPhone,
  type CreateSignInAccountBody,
  type DirectoryRole,
  type ImportJurorsBody,
  type JurorImportPreviewRow,
  type JurorImportResult,
  type JurorImportRow,
  type LoggerService,
  type ParticipantDirectory,
  type PreviewJurorImportBody,
} from "../../core";
import { createSignInAccountFn, existingAccountOf } from "../shared/signInAccountFns";
import { findRoleWithOnly } from "../team/teamFns";
import { JurorRoleNotFoundError } from "./listJudgesFn";

/**
 * Many jurors at once from a CSV (see `core/entities/juror-import.ts`). A row
 * whose e-mail or phone has an account uses it; any other row needs all four
 * fields for a new one. Logto calls are made a few at a time.
 */

const BATCH = 5;

async function inBatches<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += BATCH) {
    results.push(...(await Promise.all(items.slice(i, i + BATCH).map(run))));
  }
  return results;
}

async function jurorRole(
  directory: Pick<ParticipantDirectory, "listRoles">,
): Promise<DirectoryRole> {
  const role = findRoleWithOnly(await directory.listRoles(), "scoring:jury");
  if (!role) throw new JurorRoleNotFoundError();
  return role;
}

type CheckedRow =
  | { status: "error"; message: string }
  | { status: "new"; account: CreateSignInAccountBody; keys: string[] }
  | {
      status: "existing";
      account: ReturnType<typeof existingAccountOf>;
      keys: string[];
    };

const MISSING_LABELS: Record<keyof CreateSignInAccountBody, string> = {
  givenName: "име",
  familyName: "фамилия",
  email: "имейл",
  phone: "телефон",
};

async function checkRow(
  row: JurorImportRow,
  directory: Pick<ParticipantDirectory, "findByIdentifiers">,
): Promise<CheckedRow> {
  const email = row.email?.toLowerCase() || undefined;
  if (email && !z.email().safeParse(email).success) {
    return { status: "error", message: "Невалиден имейл" };
  }
  let phone: string | undefined;
  try {
    phone = row.phone ? normalizeLogtoPhone(row.phone) : undefined;
  } catch {
    return { status: "error", message: "Невалиден телефон" };
  }
  if (!email && !phone) {
    return { status: "error", message: "Липсват имейл и телефон" };
  }

  const matches = await directory.findByIdentifiers({ email, phone });
  if (matches.length > 1) {
    return { status: "error", message: "Имейлът и телефонът са на различни профили" };
  }
  const keys = [email && `email:${email}`, phone && `phone:${phone}`].filter(
    (key): key is string => !!key,
  );
  const [match] = matches;
  if (match) {
    return {
      status: "existing",
      account: existingAccountOf(match),
      keys: [...keys, `subject:${match.id}`],
    };
  }

  const account = {
    givenName: row.givenName ?? "",
    familyName: row.familyName ?? "",
    email: email ?? "",
    phone: phone ?? "",
  };
  const missing = (Object.keys(MISSING_LABELS) as (keyof typeof account)[]).filter(
    (field) => !account[field],
  );
  if (missing.length > 0) {
    return {
      status: "error",
      message: `Няма профил с тези данни, а за нов липсват: ${missing
        .map((field) => MISSING_LABELS[field])
        .join(", ")}`,
    };
  }
  return { status: "new", account, keys };
}

/**
 * What each row would do, without changing anything. A row repeating the
 * e-mail, the phone or the account of an earlier row is skipped. Refused at
 * once when there is no juror's role to give.
 */
export async function previewJurorImportFn(
  input: PreviewJurorImportBody,
  deps: {
    participantDirectory: Pick<ParticipantDirectory, "listRoles" | "findByIdentifiers">;
  },
): Promise<JurorImportPreviewRow[]> {
  const role = await jurorRole(deps.participantDirectory);
  const jurors = new Set(role.subjects);
  const checked = await inBatches(input.rows, (row) =>
    checkRow(row, deps.participantDirectory),
  );

  /** Row number (from 1) that first used each e-mail, phone or account. */
  const seen = new Map<string, number>();
  return checked.map((row, index) => {
    if (row.status === "error") return row;
    const earlier = row.keys.map((key) => seen.get(key)).find((n) => n !== undefined);
    if (earlier !== undefined) {
      return { status: "error", message: `Повтаря ред ${earlier}` };
    }
    for (const key of row.keys) seen.set(key, index + 1);
    return row.status === "new"
      ? { status: "new", account: row.account }
      : { status: "existing", account: row.account, isJuror: jurors.has(row.account.subject) };
  });
}

const failureMessage = (error: unknown) =>
  error instanceof DomainError ? error.message : "Неочаквана грешка";

/**
 * Makes the new accounts and gives every account the juror's role. Each row
 * stands alone: one that fails is reported and the others go on, so the
 * passwords of the accounts already made are never lost.
 */
export async function importJurorsFn(
  input: ImportJurorsBody,
  deps: {
    participantDirectory: Pick<
      ParticipantDirectory,
      "listRoles" | "assignRole" | "findByIdentifiers" | "createSignInAccount" | "findById"
    >;
    loggerService: Pick<LoggerService, "error">;
  },
): Promise<JurorImportResult> {
  const { participantDirectory, loggerService } = deps;
  const role = await jurorRole(participantDirectory);
  const jurors = new Set(role.subjects);
  const failure = (who: string, error: unknown, message = failureMessage(error)) => {
    if (!(error instanceof DomainError)) {
      loggerService.error({
        message: "Juror import row failed",
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return { who, message };
  };

  // Each row's outcome, in the order of the rows.
  const created = await inBatches(input.create, async (account) => {
    const who = `${account.givenName} ${account.familyName}`;
    let credentials;
    try {
      credentials = await createSignInAccountFn(account, { participantDirectory });
    } catch (error) {
      return { failed: failure(who, error) };
    }
    try {
      await participantDirectory.assignRole(credentials.subject, role.id);
      return { credentials };
    } catch (error) {
      return {
        credentials,
        failed: failure(
          who,
          error,
          "Профилът е създаден, но ролята „Жури“ не е дадена — внесете го отново с имейла му",
        ),
      };
    }
  });

  const existing = await inBatches(input.existing, async (subject) => {
    let who = subject;
    try {
      const profile = await participantDirectory.findById(subject);
      if (!profile) return { failed: { who, message: "Профилът вече не съществува" } };
      who = profile.name ?? profile.email ?? profile.phone ?? subject;
      if (!jurors.has(subject)) await participantDirectory.assignRole(subject, role.id);
      return { account: existingAccountOf(profile) };
    } catch (error) {
      return { failed: failure(who, error) };
    }
  });

  const result: JurorImportResult = {
    created: created.flatMap((row) => row.credentials ?? []),
    existing: existing.flatMap((row) => row.account ?? []),
    failed: [...created, ...existing].flatMap((row) => row.failed ?? []),
  };
  return result;
}
