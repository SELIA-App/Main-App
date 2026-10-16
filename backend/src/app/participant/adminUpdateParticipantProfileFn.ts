import type {
  LoggerService,
  ParticipantDirectory,
  PatchParticipantProfileFields,
  RegistrationRepository,
} from "../../core";

interface Dependencies {
  registrationRepository: RegistrationRepository;
  participantDirectory: ParticipantDirectory;
  loggerService: LoggerService;
}

/** Correct the Logto profile of the participant attached to this registration. */
export async function adminUpdateParticipantProfileFn(
  registrationId: string,
  fields: PatchParticipantProfileFields,
  { registrationRepository, participantDirectory, loggerService }: Dependencies,
): Promise<boolean> {
  const registration = await registrationRepository.get(registrationId);
  if (!registration) return false;

  const updated = await participantDirectory.patchById(registration.logtoSubject, fields);
  if (updated) loggerService.debug(`Admin corrected participant profile for registration: ${registrationId}`);
  return updated;
}
