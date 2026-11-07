import type {
  ParticipantLogisticsRepository,
  Registration,
  RegistrationRepository,
} from "../../core";
import {
  assertNotMarkedNotComing,
  NOT_COMING_SCORING_MESSAGE,
} from "../accommodation/logisticsFns";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

interface Dependencies {
  registrationRepository: RegistrationRepository;
  participantLogisticsRepository: Pick<
    ParticipantLogisticsRepository,
    "findByRegistration"
  >;
}

/**
 * Set or clear the server-timestamped work-submission marker. Neither for
 * someone marked „Няма да дойде“ (409) until the mark is undone.
 */
export async function setRegistrationTurnedInFn(
  id: string,
  turnedIn: boolean,
  dependencies: Dependencies,
): Promise<Registration | null> {
  const registration = await dependencies.registrationRepository.get(id);
  if (!registration) return null;
  if (
    registration.status === "cancelled_by_participant" ||
    registration.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  await assertNotMarkedNotComing(id, dependencies, NOT_COMING_SCORING_MESSAGE);
  return dependencies.registrationRepository.update(id, {
    turnedInAt: turnedIn ? new Date() : null,
  });
}
