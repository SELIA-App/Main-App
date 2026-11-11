import type {
  CategoryRepository,
  CriterionRepository,
  EventRepository,
  EventScoringConfigRepository,
  PhaseRepository,
  RegistrationRepository,
  ScoreRepository,
} from "../../core";
import { participationIn } from "../../core";
import { computeCategoryResults } from "./computeCategoryResults";
import { isActive } from "./scoringUnit";

export interface TopNQualificationDependencies {
  eventRepository: EventRepository;
  phaseRepository: PhaseRepository;
  registrationRepository: RegistrationRepository;
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  scoreRepository: ScoreRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
}

export interface TopNQualification {
  restricted: boolean;
  registrationIds: Set<string>;
  /**
   * When restricted: the criteria of the phases before the Top-N-only phase
   * and the null-phase ones, the only ones those not qualified took part in.
   */
  criterionIds: Set<string>;
}

/**
 * Resolves the frozen qualification set for the event's current phase.
 *
 * When the current phase is Top-N-only, membership is calculated exclusively
 * from null-phase criteria and phases ordered before the current phase. Scores
 * belonging to the current or later phases therefore cannot change who
 * qualified; they can only reorder the already-qualified participants.
 */
export async function getTopNQualification(
  scope: {
    eventId: string;
    categoryId: string;
    subcategoryId: string | null;
  },
  deps: TopNQualificationDependencies,
): Promise<TopNQualification> {
  // A group category qualifies groups across the whole category.
  const category = await deps.categoryRepository.get(scope.categoryId);
  const isGroup = category?.isGroup === true;
  if (isGroup) scope = { ...scope, subcategoryId: null };
  const event = await deps.eventRepository.get(scope.eventId);
  if (!event?.currentPhaseId) {
    return { restricted: false, registrationIds: new Set(), criterionIds: new Set() };
  }

  const currentPhase = await deps.phaseRepository.get(event.currentPhaseId);
  if (!currentPhase?.topNOnly) {
    return { restricted: false, registrationIds: new Set(), criterionIds: new Set() };
  }
  const phases = await deps.phaseRepository.listByEvent(scope.eventId);

  const exactConfig = await deps.eventScoringConfigRepository.findScope(
    scope.eventId,
    scope.categoryId,
    scope.subcategoryId,
  );
  const fallbackConfig =
    !exactConfig && scope.subcategoryId
      ? await deps.eventScoringConfigRepository.findScope(
          scope.eventId,
          scope.categoryId,
          null,
        )
      : null;
  const config = exactConfig ?? fallbackConfig;
  if (!config?.topN) {
    return { restricted: false, registrationIds: new Set(), criterionIds: new Set() };
  }
  // A division has its own ranking, so it advances on its own, also when the
  // Top-N is set only for the whole category.
  const qualificationSubcategoryId = scope.subcategoryId;

  const allCriteria = await deps.criterionRepository.listByEventCategory(scope.eventId, scope.categoryId);
  let scopedCriteria = allCriteria.filter(
    (criterion) => criterion.subcategoryId === null,
  );
  if (qualificationSubcategoryId) {
    const subcategoryCriteria = allCriteria.filter(
      (criterion) => criterion.subcategoryId === qualificationSubcategoryId,
    );
    if (subcategoryCriteria.length > 0) scopedCriteria = subcategoryCriteria;
  }

  const phaseOrder = new Map(phases.map((phase) => [phase.id, phase.order]));
  const qualifyingCriteria = scopedCriteria.filter(
    (criterion) =>
      criterion.phaseId === null ||
      (phaseOrder.get(criterion.phaseId) ?? Number.POSITIVE_INFINITY) <
        currentPhase.order,
  );

  const registrations = (
    await deps.registrationRepository.listByEvent(scope.eventId)
  ).filter(
    (registration) =>
      isActive(registration) &&
      participationIn(registration, scope.categoryId)?.turnedInAt != null &&
      (qualificationSubcategoryId === null ||
        participationIn(registration, scope.categoryId)?.subcategoryId ===
          qualificationSubcategoryId),
  );
  const registrationIds = registrations.map((registration) => registration.id);
  const scores =
    registrationIds.length > 0
      ? await deps.scoreRepository.listByRegistrationIds(registrationIds)
      : [];

  const results = computeCategoryResults({
    registrationIds,
    criteria: qualifyingCriteria.map((criterion) => ({
      id: criterion.id,
      phaseId: criterion.phaseId,
      isAutomatic: criterion.isAutomatic,
    })),
    scores: scores.map((score) => ({
      registrationId: score.registrationId,
      criterionId: score.criterionId,
      jurySubject: score.jurySubject,
      value: score.value,
      isFinished: score.isFinished,
      source: score.source,
    })),
    maxExaminers: config.maxExaminers,
    topN: config.topN,
    groupOf: isGroup
      ? groupOfRegistrations(registrations, scope.categoryId)
      : undefined,
  });

  return {
    restricted: true,
    registrationIds: new Set(results.topNRegistrationIds),
    criterionIds: new Set(qualifyingCriteria.map((criterion) => criterion.id)),
  };
}

/** Registration id → its Participant group in this category, for the members that have one. */
export function groupOfRegistrations(
  registrations: { id: string; participations: Parameters<typeof participationIn>[0]["participations"] }[],
  categoryId: string,
): Record<string, string> {
  return Object.fromEntries(
    registrations.flatMap((r) => {
      const groupId = participationIn(r, categoryId)?.participantGroupId;
      return groupId ? [[r.id, groupId] as const] : [];
    }),
  );
}
