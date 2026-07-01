import type {
  LoggerService,
  ParticipantDirectory,
  ParticipantProfile,
} from "../../core";

interface Payload {
  subject: string;
}

interface Dependencies {
  participantDirectory: ParticipantDirectory;
  loggerService: LoggerService;
}

/**
 * Resolves participant profile data from Logto (source of truth) through the
 * ParticipantDirectory port. Never reads profile data from local storage.
 */
export async function getParticipantProfileFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<ParticipantProfile | null> {
  const { subject } = payload;
  const { participantDirectory, loggerService } = dependencies;

  loggerService.debug(`Resolving participant profile from Logto: ${subject}`);
  return participantDirectory.findById(subject);
}
