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
  type PhaseRepository,
  type RegistrationRepository,
  type Score,
  type ScoreRepository,
  type SubcategoryRepository,
} from "../../core";
import { computeCategoryResults } from "./computeCategoryResults";
import { syncEventCategoryCriteriaFn } from "./syncCriteriaFromTemplate";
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

  // Bridge: reconcile criteria rows from the category's scoreTemplate first.
  const all = await syncEventCategoryCriteriaFn({ eventId, categoryId }, deps);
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

export function getCategoryResultsFn(
  payload: { eventId: string; categoryId: string },
  deps: Deps,
): Promise<ScopeResults> {
  return computeScopeResults(
    {
      eventId: payload.eventId,
      categoryId: payload.categoryId,
      subcategoryId: null,
    },
    deps,
  );
}

export async function getSubcategoryResultsFn(
  payload: { eventId: string; subcategoryId: string },
  deps: Deps,
): Promise<ScopeResults> {
  const subcategory = await deps.subcategoryRepository.get(
    payload.subcategoryId,
  );
  if (!subcategory) throw new SubcategoryNotFoundError();
  return computeScopeResults(
    {
      eventId: payload.eventId,
      categoryId: subcategory.categoryId,
      subcategoryId: payload.subcategoryId,
    },
    deps,
  );
}
