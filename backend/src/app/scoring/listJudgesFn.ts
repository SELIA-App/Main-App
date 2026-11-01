import {
  DomainError,
  type CreateSignInAccountBody,
  type ParticipantDirectory,
  type SignInCredentials,
} from "../../core";
import { createSignInAccountFn } from "../shared/signInAccountFns";
import { findRoleWithOnly } from "../team/teamFns";

export interface JudgeSummary {
  subject: string;
  name: string | null;
  email: string | null;
  username: string | null;
}

/**
 * Users eligible to be assigned as jury — everyone whose Logto role grants
 * `scoring:jury`. Used by the jury-assignment admin UI to pick judges by name.
 */
export async function listJudgesFn(deps: {
  participantDirectory: ParticipantDirectory;
}): Promise<JudgeSummary[]> {
  const users = await deps.participantDirectory.listByScope("scoring:jury");
  return users
    .map((u) => ({
      subject: u.id,
      name: u.name,
      email: u.email,
      username: u.username,
    }))
    .sort((a, b) =>
      (a.name ?? a.username ?? a.subject).localeCompare(
        b.name ?? b.username ?? b.subject,
      ),
    );
}

/** No role of ours carries only `scoring:jury`, so a new juror cannot be made one. */
export class JurorRoleNotFoundError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Няма роля само с правото „scoring:jury“ (Жури) — създайте я в Logto");
  }
}

/**
 * Makes a sign-in account for a juror who has none, with the juror's role, so
 * they can be assigned at once. The role is checked before the account is made.
 */
export async function createJurorAccountFn(
  input: CreateSignInAccountBody,
  deps: {
    participantDirectory: Pick<
      ParticipantDirectory,
      "listRoles" | "assignRole" | "findByIdentifiers" | "createSignInAccount"
    >;
  },
): Promise<SignInCredentials> {
  const role = findRoleWithOnly(await deps.participantDirectory.listRoles(), "scoring:jury");
  if (!role) throw new JurorRoleNotFoundError();
  const credentials = await createSignInAccountFn(input, deps);
  await deps.participantDirectory.assignRole(credentials.subject, role.id);
  return credentials;
}
