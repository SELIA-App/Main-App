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
  type PhaseRepository,
  type RegistrationRepository,
  type Score,
  type ScoreRepository,
  type SubcategoryRepository,
} from "../../core";
import { computeCategoryResults } from "./computeCategoryResults";
import { ScoringAccessError } from "./juryScoringFns";
import { getTopNQualification } from "./topNQualification";

export class SubcategoryNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Подкатегорията не е намерена") {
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
  /** Needed only when `jurySubject` is passed. */
  juryAssignmentRepository?: JuryAssignmentRepository;
}

export interface ScopeResults {
  scope: { eventId: string; categoryId: string; subcategoryId: string | null };
  criteria: Criterion[];
  results: CategoryResults;
  /** Registration id → code, so results can be displayed without a second call. */
  registrations: { id: string; code: string }[];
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
      r.turnedInAt !== null &&
      r.categoryId === categoryId &&
      (subcategoryId ? r.subcategoryId === subcategoryId : true),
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
  });

  return {
    scope,
    criteria,
    results,
    registrations: registrations.map((registration) => ({
      id: registration.id,
      code: registration.code,
    })),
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
