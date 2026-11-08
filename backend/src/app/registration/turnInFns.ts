import type {
  CategoryRepository,
  ParticipantLogisticsRepository,
  Registration,
  RegistrationRepository,
  ScoreRepository,
} from "../../core";
import { NOT_COMING_SCORING_MESSAGE } from "../accommodation/logisticsFns";
import {
  assertUnitAttendance,
  GroupScoredError,
  scoringUnitOf,
} from "../scoring/scoringUnit";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

interface Dependencies {
  registrationRepository: Pick<RegistrationRepository, "get" | "listByEvent" | "update">;
  categoryRepository: Pick<CategoryRepository, "get">;
  scoreRepository: Pick<ScoreRepository, "listByRegistrationIds">;
  participantLogisticsRepository: Pick<
    ParticipantLogisticsRepository,
    "findByRegistration"
  >;
}

const isCancelled = (registration: Registration) =>
  registration.status === "cancelled_by_participant" ||
  registration.status === "cancelled_by_admin";

/**
 * Set or clear the server-timestamped work-submission marker. Neither for
 * someone marked „Няма да дойде“ (409) until the mark is undone. In a group
 * category it is set or cleared for the whole group at once (run it in a unit
 * of work): never without a group, never while a member is marked „Няма да
 * дойде“, and not cleared once the group has scores.
 */
export async function setRegistrationTurnedInFn(
  id: string,
  turnedIn: boolean,
  dependencies: Dependencies,
): Promise<{ registration: Registration; memberIds: string[] } | null> {
  const registration = await dependencies.registrationRepository.get(id);
  if (!registration) return null;
  if (isCancelled(registration)) throw new CancelledRegistrationImmutableError();
  const unit = await scoringUnitOf(registration, dependencies);
  await assertUnitAttendance(unit, NOT_COMING_SCORING_MESSAGE, dependencies);
  if (unit.isGroup && !turnedIn) {
    const scores = await dependencies.scoreRepository.listByRegistrationIds(
      unit.members.map((member) => member.id),
    );
    if (scores.length > 0) throw new GroupScoredError();
  }
  const turnedInAt = turnedIn ? new Date() : null;
  let updated: Registration | null = null;
  for (const member of unit.members) {
    const row = await dependencies.registrationRepository.update(member.id, {
      turnedInAt,
    });
    if (member.id === registration.id) updated = row;
  }
  return {
    registration: updated ?? registration,
    memberIds: unit.members.map((member) => member.id),
  };
}
