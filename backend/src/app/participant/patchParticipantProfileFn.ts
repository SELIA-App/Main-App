import {
  DomainError,
  type LoggerService,
  type ParticipantDirectory,
  type PatchParticipantProfileFields,
} from "../../core";

const PROFILE_FIELD_LABELS: Record<string, string> = {
  givenName: "собствено име",
  middleName: "бащино име",
  familyName: "фамилия",
  birthdate: "рождена дата",
  gender: "пол",
};

/**
 * A participant tried to change personal details that are already set. They
 * can only be filled in once (during the first registration); corrections go
 * through the organisers.
 */
export class ProfileFieldsLockedError extends DomainError {
  readonly status = 409 as const;

  constructor(readonly fields: string[]) {
    super(
      `Попълнените лични данни не могат да се променят (${fields.map((field) => PROFILE_FIELD_LABELS[field] ?? field).join(", ")}); за корекция се свържете с организаторите`,
    );
  }
}

interface Payload {
  subject: string;
  fields: PatchParticipantProfileFields;
}

interface Dependencies {
  participantDirectory: ParticipantDirectory;
  loggerService: LoggerService;
}

const normalize = (value: unknown) =>
  typeof value === "string" ? value.trim() : value;

/**
 * Fills in the caller's missing personal details in Logto (source of truth).
 * A field that already has a value can't be changed: sending the same value is
 * accepted (the registration form re-sends everything), a different one throws
 * {@link ProfileFieldsLockedError}. Returns false if the participant is unknown.
 */
export async function patchParticipantProfileFn(
  { subject, fields }: Payload,
  { participantDirectory, loggerService }: Dependencies,
): Promise<boolean> {
  const current = participantDirectory.findByIdFresh
    ? await participantDirectory.findByIdFresh(subject)
    : await participantDirectory.findById(subject);
  if (!current) return false;

  const missing: PatchParticipantProfileFields = {};
  const locked: string[] = [];
  for (const key of Object.keys(fields) as (keyof PatchParticipantProfileFields)[]) {
    const next = fields[key];
    if (next === undefined) continue;
    const existing = current[key];
    // Empty or whitespace-only counts as not filled in yet.
    if (existing == null || normalize(existing) === "") {
      (missing as Record<string, unknown>)[key] = next;
    } else if (normalize(existing) !== normalize(next)) {
      locked.push(key);
    }
  }

  if (locked.length > 0) throw new ProfileFieldsLockedError(locked);
  if (Object.keys(missing).length === 0) return true;

  loggerService.debug(`Filling in participant profile in Logto: ${subject}`);
  return participantDirectory.patchById(subject, missing);
}
