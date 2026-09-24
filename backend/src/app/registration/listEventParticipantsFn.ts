import type {
  ParticipantDirectory,
  ParticipantProfile,
  Registration,
  RegistrationRepository,
} from "../../core";

export interface EventParticipant {
  registration: Registration;
  /** Resolved from Logto via the ParticipantDirectory; null if not found. */
  participant: ParticipantProfile | null;
  /** Resolved only for administrator cancellations. */
  cancellationActor: ParticipantProfile | null;
}

interface Payload {
  eventId: string;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
  participantDirectory: ParticipantDirectory;
}

/**
 * Admin view: registrations for an event, each enriched with the participant's
 * Logto profile (resolved on demand through the ParticipantDirectory port).
 * This is a first-party admin projection, not a general participant-data API.
 */
export async function listEventParticipantsFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<EventParticipant[]> {
  const { registrationRepository, participantDirectory } = dependencies;

  const registrations = await registrationRepository.listByEvent(
    payload.eventId,
  );

  return Promise.all(
    registrations.map(async (registration) => {
      const [participant, cancellationActor] = await Promise.all([
        participantDirectory
          .findById(registration.logtoSubject)
          .catch(() => null),
        registration.cancellationSource === "admin" &&
        registration.cancelledBySubject
          ? participantDirectory
              .findById(registration.cancelledBySubject)
              .catch(() => null)
          : Promise.resolve(null),
      ]);
      return { registration, participant, cancellationActor };
    }),
  );
}
