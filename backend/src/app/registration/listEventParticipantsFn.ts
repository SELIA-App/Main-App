import type {
  ParticipantDirectory,
  ParticipantProfile,
  Registration,
  RegistrationRepository,
  RegistrationStatus,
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

const STATUS_ORDER: Record<RegistrationStatus, number> = {
  confirmed: 0,
  waitlisted: 1,
  cancelled_by_participant: 2,
  cancelled_by_admin: 3,
};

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

  registrations.sort((a, b) => {
    const statusDiff = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99);
    if (statusDiff !== 0) return statusDiff;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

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

  await participantDirectory.ensureAllIds(uniqueSubjects);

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
