import {
  DomainError,
  WORK_DECLARATION_EXPIRING_SOON_DAYS,
  type ActiveWorkDeclaration,
  type Clock,
  type CreateWorkDeclarationBody,
  type CreateWorkDeclarationSignatureBody,
  type ParticipantDirectory,
  type UpdateWorkDeclarationBody,
  type WorkDeclaration,
  type WorkDeclarationRepository,
  type WorkDeclarationSignature,
  type WorkDeclarationSignatureRepository,
  type WorkDeclarationSignatureView,
  type WorkDeclarationSigner,
  type WorkDeclarationStatus,
  type WorkDeclarationView,
} from "../../core";
import { addDays, daysBetween, sofiaDateOf } from "../schedule/dates";

/**
 * Work declarations (`system:admin`): the declarations people sign because
 * they work on our contests, and every signing of them, recorded by staff from
 * the paper. They belong to no event. Every signing is kept; for one person
 * and one declaration only the latest counts.
 */

export class WorkDeclarationNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Декларацията не е намерена");
  }
}

export class WorkDeclarationNameTakenError extends DomainError {
  readonly status = 409 as const;
  constructor(name: string) {
    super(`Вече има декларация „${name}“`);
  }
}

/** A declaration someone signed is archived, not deleted. */
export class WorkDeclarationInUseError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Декларацията е подписвана и не може да бъде изтрита. Архивирайте я.");
  }
}

export class WorkDeclarationArchivedError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Декларацията е архивирана и не може да бъде подписвана");
  }
}

export class WorkDeclarationSignatureNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Подписът не е намерен");
  }
}

export class WorkDeclarationSignedInFutureError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Датата на подписване не може да е в бъдещето");
  }
}

/** The same person signed the same declaration on that date already. */
export class WorkDeclarationSignatureExistsError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Вече е отбелязан подпис на тази декларация на тази дата");
  }
}

export class WorkDeclarationAccountNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Акаунтът не е намерен");
  }
}

// --- Validity ----------------------------------------------------------------

/**
 * The last day a signature is valid: it expires `validityDays` days after it
 * was signed (signed on 1 January for 365 days → valid until 31 December).
 * Computed, never stored, so changing the declaration's term moves every
 * signature's date.
 */
export function validUntilOf(
  signedOn: string,
  validityDays: number | null,
): string | null {
  return validityDays === null ? null : addDays(signedOn, validityDays - 1);
}

/** How a signature valid until `validUntil` stands on `today`. */
export function statusOf(
  validUntil: string | null,
  today: string,
): WorkDeclarationStatus {
  if (validUntil === null) return "valid";
  const left = daysBetween(today, validUntil);
  if (left < 0) return "expired";
  return left <= WORK_DECLARATION_EXPIRING_SOON_DAYS ? "expiring_soon" : "valid";
}

const todayOf = (clock: Clock) => sofiaDateOf(clock.now());

/** Newest signing first; on equal dates the later recorded one. */
const newestFirst = (a: WorkDeclarationSignature, b: WorkDeclarationSignature) =>
  b.signedOn.localeCompare(a.signedOn) ||
  b.createdAt.getTime() - a.createdAt.getTime();

const keyOf = (signature: Pick<WorkDeclarationSignature, "declarationId" | "subject">) =>
  `${signature.declarationId} ${signature.subject}`;

/** Each signature as it stands today, newest first. */
function viewsOf(
  signatures: WorkDeclarationSignature[],
  declarations: Map<string, WorkDeclaration>,
  today: string,
): WorkDeclarationSignatureView[] {
  const seen = new Set<string>();
  return [...signatures].sort(newestFirst).map((signature) => {
    const declaration = declarations.get(signature.declarationId);
    const validUntil = validUntilOf(
      signature.signedOn,
      declaration?.validityDays ?? null,
    );
    const status = statusOf(validUntil, today);
    const current = !seen.has(keyOf(signature));
    seen.add(keyOf(signature));
    return {
      id: signature.id,
      declarationId: signature.declarationId,
      signedOn: signature.signedOn,
      validUntil,
      status,
      current,
      active: current && status !== "expired" && !declaration?.archivedAt,
      recordedBy: signature.recordedBy,
      createdAt: signature.createdAt,
    };
  });
}

// --- Declarations ------------------------------------------------------------

export interface WorkDeclarationDependencies {
  workDeclarationRepository: WorkDeclarationRepository;
  workDeclarationSignatureRepository: WorkDeclarationSignatureRepository;
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, "bg");

/**
 * Every declaration, those in use first, each by name, with how many people's
 * latest signature is valid, expiring soon or expired.
 */
export async function listWorkDeclarationsFn(
  dependencies: WorkDeclarationDependencies & { clock: Clock },
): Promise<WorkDeclarationView[]> {
  const [declarations, signatures] = await Promise.all([
    dependencies.workDeclarationRepository.getAll(),
    dependencies.workDeclarationSignatureRepository.getAll(),
  ]);
  const byId = new Map(declarations.map((d) => [d.id, d]));
  const views = viewsOf(signatures, byId, todayOf(dependencies.clock));
  return [...declarations]
    .sort((a, b) => Number(!!a.archivedAt) - Number(!!b.archivedAt) || byName(a, b))
    .map((declaration) => {
      const counts = { valid: 0, expiringSoon: 0, expired: 0 };
      for (const view of views) {
        if (view.declarationId !== declaration.id || !view.current) continue;
        if (view.status === "valid") counts.valid += 1;
        else if (view.status === "expiring_soon") counts.expiringSoon += 1;
        else counts.expired += 1;
      }
      return { ...declaration, counts };
    });
}

async function requireDeclaration(
  id: string,
  dependencies: Pick<WorkDeclarationDependencies, "workDeclarationRepository">,
): Promise<WorkDeclaration> {
  const declaration = await dependencies.workDeclarationRepository.get(id);
  if (!declaration) throw new WorkDeclarationNotFoundError();
  return declaration;
}

async function requireFreeName(
  name: string,
  exceptId: string | null,
  dependencies: Pick<WorkDeclarationDependencies, "workDeclarationRepository">,
): Promise<void> {
  const taken = await dependencies.workDeclarationRepository.findOne([
    { field: "name", operator: "eq", value: name },
  ]);
  if (taken && taken.id !== exceptId) throw new WorkDeclarationNameTakenError(name);
}

/** Run serializable: the name must be free. */
export async function createWorkDeclarationFn(
  body: CreateWorkDeclarationBody,
  dependencies: Pick<WorkDeclarationDependencies, "workDeclarationRepository">,
): Promise<WorkDeclaration> {
  await requireFreeName(body.name, null, dependencies);
  return dependencies.workDeclarationRepository.create({
    name: body.name,
    description: body.description,
    validityDays: body.validityDays,
  });
}

/**
 * Renames, describes, sets the term of, archives or brings back a
 * declaration. A new term applies to every signature already recorded.
 * Run serializable: the name must be free.
 */
export async function updateWorkDeclarationFn(
  payload: { id: string; body: UpdateWorkDeclarationBody },
  dependencies: Pick<WorkDeclarationDependencies, "workDeclarationRepository"> & {
    clock: Clock;
  },
): Promise<WorkDeclaration> {
  const declaration = await requireDeclaration(payload.id, dependencies);
  const { archived, ...fields } = payload.body;
  if (fields.name !== undefined) {
    await requireFreeName(fields.name, declaration.id, dependencies);
  }
  const archivedAt =
    archived === undefined
      ? {}
      : archived
        ? { archivedAt: declaration.archivedAt ?? dependencies.clock.now() }
        : { archivedAt: null };
  const updated = await dependencies.workDeclarationRepository.update(
    declaration.id,
    { ...fields, ...archivedAt },
  );
  if (!updated) throw new WorkDeclarationNotFoundError();
  return updated;
}

/** Deletes a declaration nobody signed; one that was signed is archived instead. */
export async function deleteWorkDeclarationFn(
  payload: { id: string },
  dependencies: WorkDeclarationDependencies,
): Promise<void> {
  await requireDeclaration(payload.id, dependencies);
  const signed = await dependencies.workDeclarationSignatureRepository.findOne([
    { field: "declarationId", operator: "eq", value: payload.id },
  ]);
  if (signed) throw new WorkDeclarationInUseError();
  await dependencies.workDeclarationRepository.delete(payload.id);
}

// --- Signatures --------------------------------------------------------------

/** Everyone with at least one signature, by name, each with all of theirs. */
export async function listWorkDeclarationSignersFn(
  dependencies: WorkDeclarationDependencies & {
    clock: Clock;
    participantDirectory: Pick<ParticipantDirectory, "ensureAllIds" | "findById">;
  },
): Promise<WorkDeclarationSigner[]> {
  const [declarations, signatures] = await Promise.all([
    dependencies.workDeclarationRepository.getAll(),
    dependencies.workDeclarationSignatureRepository.getAll(),
  ]);
  if (signatures.length === 0) return [];
  const byId = new Map(declarations.map((d) => [d.id, d]));
  const views = viewsOf(signatures, byId, todayOf(dependencies.clock));
  const subjectOf = new Map(signatures.map((s) => [s.id, s.subject]));
  const subjects = [...new Set(signatures.map((s) => s.subject))];
  await dependencies.participantDirectory.ensureAllIds(subjects);
  const signers = await Promise.all(
    subjects.map(async (subject): Promise<WorkDeclarationSigner> => {
      const profile = await dependencies.participantDirectory.findById(subject);
      return {
        subject,
        name: profile?.name ?? null,
        email: profile?.email ?? null,
        phone: profile?.phone ?? null,
        username: profile?.username ?? null,
        signatures: views.filter((view) => subjectOf.get(view.id) === subject),
      };
    }),
  );
  return signers.sort((a, b) =>
    (a.name ?? a.subject).localeCompare(b.name ?? b.subject, "bg"),
  );
}

function requireSignedOn(signedOn: string, dependencies: { clock: Clock }): void {
  if (signedOn > todayOf(dependencies.clock)) {
    throw new WorkDeclarationSignedInFutureError();
  }
}

async function requireNoSignatureOn(
  signature: Pick<WorkDeclarationSignature, "declarationId" | "subject" | "signedOn">,
  exceptId: string | null,
  dependencies: Pick<WorkDeclarationDependencies, "workDeclarationSignatureRepository">,
): Promise<void> {
  const existing = await dependencies.workDeclarationSignatureRepository.findOne([
    { field: "declarationId", operator: "eq", value: signature.declarationId },
    { field: "subject", operator: "eq", value: signature.subject },
    { field: "signedOn", operator: "eq", value: signature.signedOn },
  ]);
  if (existing && existing.id !== exceptId) {
    throw new WorkDeclarationSignatureExistsError();
  }
}

/**
 * Records that an account signed a declaration on a date. An earlier signing
 * stays as history. Run serializable: the date must be free.
 */
export async function createWorkDeclarationSignatureFn(
  payload: CreateWorkDeclarationSignatureBody & { actor: string },
  dependencies: WorkDeclarationDependencies & {
    clock: Clock;
    participantDirectory: Pick<ParticipantDirectory, "ensureAllIds" | "findById">;
  },
): Promise<WorkDeclarationSignature> {
  const declaration = await requireDeclaration(payload.declarationId, dependencies);
  // The name is in the body for the audit trail; a stale one is refused like an unknown id.
  if (declaration.name !== payload.declarationName) throw new WorkDeclarationNotFoundError();
  if (declaration.archivedAt) throw new WorkDeclarationArchivedError();
  requireSignedOn(payload.signedOn, dependencies);
  await dependencies.participantDirectory.ensureAllIds([payload.subject]);
  if (!(await dependencies.participantDirectory.findById(payload.subject))) {
    throw new WorkDeclarationAccountNotFoundError();
  }
  await requireNoSignatureOn(payload, null, dependencies);
  return dependencies.workDeclarationSignatureRepository.create({
    declarationId: payload.declarationId,
    subject: payload.subject,
    signedOn: payload.signedOn,
    recordedBy: payload.actor,
  });
}

/** Corrects the date of a signature. Run serializable: the date must be free. */
export async function updateWorkDeclarationSignatureFn(
  payload: { id: string; signedOn: string },
  dependencies: Pick<WorkDeclarationDependencies, "workDeclarationSignatureRepository"> & {
    clock: Clock;
  },
): Promise<WorkDeclarationSignature> {
  const signature = await dependencies.workDeclarationSignatureRepository.get(payload.id);
  if (!signature) throw new WorkDeclarationSignatureNotFoundError();
  requireSignedOn(payload.signedOn, dependencies);
  await requireNoSignatureOn(
    { ...signature, signedOn: payload.signedOn },
    signature.id,
    dependencies,
  );
  const updated = await dependencies.workDeclarationSignatureRepository.update(
    signature.id,
    { signedOn: payload.signedOn },
  );
  if (!updated) throw new WorkDeclarationSignatureNotFoundError();
  return updated;
}

/** Removes a signature recorded by mistake. */
export async function deleteWorkDeclarationSignatureFn(
  payload: { id: string },
  dependencies: Pick<WorkDeclarationDependencies, "workDeclarationSignatureRepository">,
): Promise<void> {
  const signature = await dependencies.workDeclarationSignatureRepository.get(payload.id);
  if (!signature) throw new WorkDeclarationSignatureNotFoundError();
  await dependencies.workDeclarationSignatureRepository.delete(signature.id);
}

/**
 * Each subject's active declarations (latest signature not expired, the
 * declaration not archived), by name: what the Event team page shows.
 */
export async function activeWorkDeclarationsOf(
  subjects: string[],
  dependencies: {
    workDeclarationRepository: Pick<WorkDeclarationRepository, "getAll">;
    workDeclarationSignatureRepository: Pick<WorkDeclarationSignatureRepository, "getAll">;
    clock: Clock;
  },
): Promise<Map<string, ActiveWorkDeclaration[]>> {
  const result = new Map<string, ActiveWorkDeclaration[]>();
  if (subjects.length === 0) return result;
  const [declarations, signatures] = await Promise.all([
    dependencies.workDeclarationRepository.getAll(),
    dependencies.workDeclarationSignatureRepository.getAll({
      constraints: [{ field: "subject", operator: "in", value: subjects }],
    }),
  ]);
  const byId = new Map(declarations.map((d) => [d.id, d]));
  const subjectOf = new Map(signatures.map((s) => [s.id, s.subject]));
  for (const view of viewsOf(signatures, byId, todayOf(dependencies.clock))) {
    const declaration = byId.get(view.declarationId);
    if (!view.active || !declaration) continue;
    const subject = subjectOf.get(view.id)!;
    result.set(subject, [
      ...(result.get(subject) ?? []),
      {
        declarationId: declaration.id,
        name: declaration.name,
        validUntil: view.validUntil,
        expiringSoon: view.status === "expiring_soon",
      },
    ]);
  }
  for (const list of result.values()) list.sort(byName);
  return result;
}
