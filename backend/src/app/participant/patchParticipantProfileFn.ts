import type {
  LoggerService,
  ParticipantDirectory,
  PatchParticipantProfileFields,
} from "../../core";

interface Payload {
  subject: string;
  fields: PatchParticipantProfileFields;
}

interface Dependencies {
  participantDirectory: ParticipantDirectory;
  loggerService: LoggerService;
}

/**
 * Resolves participant profile data from Logto (source of truth) through the
 * ParticipantDirectory port. Never reads profile data from local storage.
 */
export async function patchParticipantProfileFn(
  { subject, fields }: Payload,
  { participantDirectory, loggerService }: Dependencies
): Promise<boolean> {
  loggerService.debug(`Patching participant profile from Logto: ${subject}`);
  return participantDirectory.patchById(subject, fields);
}
