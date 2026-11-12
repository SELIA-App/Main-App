import {
  DomainError,
  type CategoryRepository,
  type CategoryResults,
  type Criterion,
  type CriterionRepository,
  type EngineCriterion,
  type EngineScore,
  type EventScoringConfigRepository,
  type EventRepository,
  type JuryAssignmentRepository,
  type ParticipantGroupRepository,
  type PhaseRepository,
  type RegistrationRepository,
  type Score,
  type ScoreRepository,
  type SubcategoryRepository,
  participationIn,
  type ParticipantLogisticsRepository,
} from "../../core";
import { computeCategoryResults } from "./computeCategoryResults";
import { ScoringAccessError } from "./juryScoringFns";
import { isActive } from "./scoringUnit";
import { getTopNQualification, groupOfRegistrations } from "./topNQualification";

export class SubcategoryNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Възрастовата група не е намерена") {
    super(message);
  }
}

/** A group category is ranked as a whole: subcategories do not split groups. */
export class GroupCategorySubcategoryResultsError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Груповата категория се класира само като цяло, не по възрастови групи.",
  ) {
    super(message);
  }
}

interface Deps {
  registrationRepository: RegistrationRepository;
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  scoreRepository: ScoreRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
  subcategoryRepository: SubcategoryRepository;
  eventRepository: EventRepository;
  phaseRepository: PhaseRepository;
  participantGroupRepository: Pick<ParticipantGroupRepository, "listByEventCategory">;
  /** „Няма да дойде“ of a group member sends the group to „Чакат оправяне“. */
  participantLogisticsRepository: Pick<ParticipantLogisticsRepository, "listByEvent">;
  /** Needed only when `jurySubject` is passed. */
  juryAssignmentRepository?: JuryAssignmentRepository;
}

export interface ScopeResults {
  scope: { eventId: string; categoryId: string; subcategoryId: string | null };
  criteria: Criterion[];
  results: CategoryResults;
  /** Registration id → code, so results can be displayed without a second call. */
  registrations: { id: string; code: string }[];
  /** A group category's Participant groups that turned in; empty otherwise. */
  groups: {
    id: string;
    name: string;
    registrationIds: string[];
    /**
     * A member is marked „Няма да дойде“: the group has no place and is not
     * among the ranking's places until the member is taken out or the mark is
     * undone (it still counts for Top-N). Derived, never stored.
     */
    awaitingFix: boolean;
  }[];
}

const toEngineCriterion = (c: Criterion): EngineCriterion => ({
  id: c.id,
  phaseId: c.phaseId,
  isAutomatic: c.isAutomatic,
});

const toEngineScore = (s: Score): EngineScore => ({
  registrationId: s.registrationId,
  criterionId: s.criterionId,
  jurySubject: s.jurySubject,
  value: s.value,
  isFinished: s.isFinished,
  source: s.source,
});

/** Loads a scope's criteria/registrations/scores/config and runs the engine. */
async function computeScopeResults(
  scope: { eventId: string; categoryId: string; subcategoryId: string | null },
  deps: Deps,
): Promise<ScopeResults> {
  const { eventId, categoryId, subcategoryId } = scope;
  const category = await deps.categoryRepository.get(categoryId);
  const isGroup = category?.isGroup === true;
  if (isGroup && subcategoryId) throw new GroupCategorySubcategoryResultsError();

  const all = await deps.criterionRepository.listByEventCategory(eventId, categoryId);
  let criteria = all.filter((c) => c.subcategoryId === null);
  if (subcategoryId) {
    const sub = all.filter((c) => c.subcategoryId === subcategoryId);
    if (sub.length > 0) criteria = sub;
  }

  // Participants in scope.
  const registrations = (
    await deps.registrationRepository.listByEvent(eventId)
  ).filter(
    (r) =>
      isActive(r) &&
      participationIn(r, categoryId)?.turnedInAt != null &&
      (subcategoryId
        ? participationIn(r, categoryId)?.subcategoryId === subcategoryId
        : true),
  );
  const registrationIds = registrations.map((r) => r.id);

  const scores =
    await deps.scoreRepository.listByRegistrationIds(registrationIds);

  const scoped = await deps.eventScoringConfigRepository.findScope(
    eventId,
    categoryId,
    subcategoryId,
  );
  const fallback =
    !scoped && subcategoryId
      ? await deps.eventScoringConfigRepository.findScope(
          eventId,
          categoryId,
          null,
        )
      : null;
  const config = scoped ?? fallback;

  // Groups with a member marked „Няма да дойде“ have no place (derived, not stored).
  const groupOf = isGroup ? groupOfRegistrations(registrations, categoryId) : {};
  const awaitingGroupIds = new Set<string>();
  if (isGroup) {
    const notComing = new Set(
      (await deps.participantLogisticsRepository.listByEvent(eventId))
        .filter((l) => !l.willAttend)
        .map((l) => l.registrationId),
    );
    for (const r of registrations) {
      if (notComing.has(r.id) && groupOf[r.id]) awaitingGroupIds.add(groupOf[r.id]!);
    }
  }
  const noPlaceRegistrationIds = registrations
    .filter((r) => awaitingGroupIds.has(groupOf[r.id] ?? ""))
    .map((r) => r.id);

  const qualification = await getTopNQualification(scope, deps);
  const fixedTopNRegistrationIds = qualification.restricted
    ? [...qualification.registrationIds]
    : undefined;
  const results = computeCategoryResults({
    registrationIds,
    criteria: criteria.map(toEngineCriterion),
    scores: scores.map(toEngineScore),
    maxExaminers: config?.maxExaminers ?? 2,
    topN: config?.topN ?? null,
    rankingRegistrationIds: fixedTopNRegistrationIds,
    fixedTopNRegistrationIds,
    nonQualifiedCriterionIds: qualification.restricted
      ? [...qualification.criterionIds]
      : undefined,
    groupOf: isGroup ? groupOf : undefined,
    noPlaceRegistrationIds,
  });

  const groups = isGroup
    ? (await deps.participantGroupRepository.listByEventCategory(eventId, categoryId))
        .map((group) => ({
          id: group.id,
          name: group.name,
          registrationIds: registrations
            .filter((r) => groupOf[r.id] === group.id)
            .map((r) => r.id),
          awaitingFix: awaitingGroupIds.has(group.id),
        }))
        .filter((group) => group.registrationIds.length > 0)
    : [];

  return {
    scope,
    criteria,
    results,
    registrations: registrations.map((registration) => ({
      id: registration.id,
      code: registration.code,
    })),
    groups,
  };
}

/**
 * A juror (without admin/coordinator/service rights) reads results only for
 * categories they have a jury assignment in; for a subcategory, an assignment
 * covering it. `jurySubject` is set only for such a caller.
 */
async function assertJuryAssigned(
  scope: { eventId: string; categoryId: string; subcategoryId: string | null },
  jurySubject: string | undefined,
  deps: Deps,
): Promise<void> {
  if (jurySubject === undefined) return;
  const assignments = await deps.juryAssignmentRepository!.listByJury(
    scope.eventId,
    jurySubject,
  );
  const covered = assignments.some(
    (a) =>
      a.categoryId === scope.categoryId &&
      (scope.subcategoryId === null ||
        a.subcategoryId === null ||
        a.subcategoryId === scope.subcategoryId),
  );
  if (!covered) throw new ScoringAccessError();
}

export async function getCategoryResultsFn(
  payload: { eventId: string; categoryId: string; jurySubject?: string },
  deps: Deps,
): Promise<ScopeResults> {
  const scope = {
    eventId: payload.eventId,
    categoryId: payload.categoryId,
    subcategoryId: null,
  };
  await assertJuryAssigned(scope, payload.jurySubject, deps);
  return computeScopeResults(scope, deps);
}

export async function getSubcategoryResultsFn(
  payload: { eventId: string; subcategoryId: string; jurySubject?: string },
  deps: Deps,
): Promise<ScopeResults> {
  const subcategory = await deps.subcategoryRepository.get(
    payload.subcategoryId,
  );
  if (!subcategory) throw new SubcategoryNotFoundError();
  const scope = {
    eventId: payload.eventId,
    categoryId: subcategory.categoryId,
    subcategoryId: payload.subcategoryId,
  };
  await assertJuryAssigned(scope, payload.jurySubject, deps);
  return computeScopeResults(scope, deps);
}
