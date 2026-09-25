import type {
  ParticipantDirectory,
  ParticipantProfile,
  Registration,
  RegistrationRepository,
} from "../../core";
import { mapConcurrent } from "../shared/mapConcurrent";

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

  const uniqueSubjects = [
    ...new Set(
      registrations.flatMap((r) => [
        r.logtoSubject,
        ...(r.status === "cancelled_by_admin" && r.cancelledBySubject
          ? [r.cancelledBySubject]
          : []),
      ]),
    ),
  ];

  const profiles = await mapConcurrent(
    uniqueSubjects,
    10,
    async (subject) =>
      [
        subject,
        await participantDirectory.findById(subject).catch(() => null),
      ] as const,
  );
  const profileMap = new Map(profiles);

  return registrations.map((registration) => ({
    registration,
    participant: profileMap.get(registration.logtoSubject) ?? null,
    cancellationActor:
      registration.status === "cancelled_by_admin" &&
      registration.cancelledBySubject
        ? profileMap.get(registration.cancelledBySubject) ?? null
        : null,
  }));
}
