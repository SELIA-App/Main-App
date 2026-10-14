import type {
  ParticipantDirectory,
  Registration,
  RegistrationRepository,
} from "../../core";
import { mapConcurrent } from "../shared/mapConcurrent";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

export interface TurnInParticipant {
  registrationId: string;
  code: string;
  fullName: string;
  turnedInAt: Date | null;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
  participantDirectory: ParticipantDirectory;
}

/** Minimal named roster for the work-submission desk. */
export async function listTurnInParticipantsFn(
  eventId: string,
  dependencies: Dependencies,
): Promise<TurnInParticipant[]> {
  const registrations = (
    await dependencies.registrationRepository.listByEvent(eventId)
  ).filter(
    (registration) =>
      registration.status === "confirmed" ||
      registration.status === "waitlisted",
  );

  const subjects = [...new Set(registrations.map((row) => row.logtoSubject))];
  await dependencies.participantDirectory.ensureAllIds(subjects);
  const profiles = new Map(
    await mapConcurrent(
      subjects,
      10,
      async (subject) =>
        [
          subject,
          await dependencies.participantDirectory
            .findById(subject)
            .catch(() => null),
        ] as const,
    ),
  );

  return registrations
    .map((registration) => {
      const profile = profiles.get(registration.logtoSubject);
      const fullName = [
        profile?.givenName,
        profile?.middleName,
        profile?.familyName,
      ]
        .filter((part): part is string => Boolean(part))
        .join(" ");
      return {
        registrationId: registration.id,
        code: registration.code,
        fullName:
          fullName ||
          profile?.name ||
          profile?.username ||
          registration.logtoSubject,
        turnedInAt: registration.turnedInAt,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code, "bg", { numeric: true }));
}

/** Set or clear the server-timestamped work-submission marker. */
export async function setRegistrationTurnedInFn(
  id: string,
  turnedIn: boolean,
  dependencies: Pick<Dependencies, "registrationRepository">,
): Promise<Registration | null> {
  const registration = await dependencies.registrationRepository.get(id);
  if (!registration) return null;
  if (
    registration.status === "cancelled_by_participant" ||
    registration.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  return dependencies.registrationRepository.update(id, {
    turnedInAt: turnedIn ? new Date() : null,
  });
}
