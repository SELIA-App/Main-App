import type { LoggerService, ParticipantRepository } from "../../core";

interface Payload {
  subject: string;
}

interface Dependencies {
  participantRepository: ParticipantRepository;
  loggerService: LoggerService;
}

/**
 * Domain onboarding for a participant. Idempotent — safe to call on every
 * authenticated request (lazy provisioning). Records only the Logto subject as
 * a domain reference; profile data stays in Logto.
 */
export async function provisionParticipantFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<void> {
  const { subject } = payload;
  const { participantRepository, loggerService } = dependencies;

  await participantRepository.ensure(subject);
  loggerService.debug(`Participant provisioned: ${subject}`);
}
