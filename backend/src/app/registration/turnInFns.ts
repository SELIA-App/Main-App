import {
  mainParticipation,
  type CategoryRepository,
  type CriterionRepository,
  ParticipationRepository,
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
  unitParticipations,
} from "../scoring/scoringUnit";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

interface Dependencies {
  registrationRepository: Pick<RegistrationRepository, "get" | "listByEvent">;
  participationRepository: Pick<ParticipationRepository, "update">;
  categoryRepository: Pick<CategoryRepository, "get">;
  criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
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
 * category it is set or cleared for the whole group at once, in that
 * category only (run it in a unit of work): never without a group, never while a member is marked „Няма да
 * дойде“, and not cleared once the group has scores.
 */
export async function setRegistrationTurnedInFn(
  id: string,
  turnedIn: boolean,
  dependencies: Dependencies,
  /** Logto subject of whoever records it; stored with the turn-in. */
  actorSubject: string,
  /** The category whose participation is turned in; absent: the main one. */
  categoryId?: string,
): Promise<{ registration: Registration; memberIds: string[] } | null> {
  const registration = await dependencies.registrationRepository.get(id);
  if (!registration) return null;
  if (isCancelled(registration)) throw new CancelledRegistrationImmutableError();
  const unit = await scoringUnitOf(
    registration,
    categoryId ?? mainParticipation(registration).categoryId,
    dependencies,
  );
  await assertUnitAttendance(unit, NOT_COMING_SCORING_MESSAGE, dependencies);
  if (unit.isGroup && !turnedIn) {
    // Only this category's scores count: a member's scores elsewhere do not.
    const criterionIds = new Set(
      (
        await dependencies.criterionRepository.listByEventCategory(
          registration.eventId,
          unit.categoryId as string,
        )
      ).map((criterion) => criterion.id),
    );
    const scores = await dependencies.scoreRepository.listByRegistrationIds(
      unit.members.map((member) => member.id),
    );
    if (scores.some((score) => criterionIds.has(score.criterionId))) {
      throw new GroupScoredError();
    }
  }
  const turnedInAt = turnedIn ? new Date() : null;
  for (const participation of unitParticipations(unit)) {
    await dependencies.participationRepository.update(participation.id, {
      turnedInAt,
      turnedInBySubject: turnedIn ? actorSubject : null,
    });
  }
  return {
    registration:
      (await dependencies.registrationRepository.get(registration.id)) ??
      registration,
    memberIds: unit.members.map((member) => member.id),
  };
}
