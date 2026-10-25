import {
  DomainError,
  type CategoryRepository,
  type Criterion,
  type CriterionRepository,
  type ScoreCriterion,
  type ScoreRepository,
} from "../../core";
import { CriterionHasScoresError } from "./criteriaFns";

interface Deps {
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  scoreRepository?: ScoreRepository;
}

/**
 * Criterion identity is the label within an (event, category). Renaming a label
 * is treated as remove+add (its scores are dropped by cascade); adjusting points
 * or the auto/jury flag preserves the row and its scores.
 */
export async function syncCriteriaFn(
  { eventId, categoryId, criteria }: { eventId: string | null; categoryId: string; criteria: ScoreCriterion[] },
  { criterionRepository, scoreRepository }: Deps,
): Promise<Criterion[]> {
  const existing = await criterionRepository.listByEventCategory(
    eventId,
    categoryId,
  );

  const byLabel = new Map(existing.map((c) => [c.name, c]));
  const templateLabels = new Set(criteria.map((c) => c.label));

  // Upsert each template criterion (keyed by label).
  for (const [index, crit] of criteria.entries()) {
    const current = byLabel.get(crit.label);
    if (current) {
      if (
        current.maxPoints !== crit.maxPoints ||
        current.isAutomatic !== crit.computed ||
        current.position !== index
      ) {
        if (current.maxPoints !== crit.maxPoints && scoreRepository) {
          const scores = await scoreRepository.getAll({
            constraints: [{ field: "criterionId", operator: "eq", value: current.id }],
          });
          if (scores.length > 0) {
            throw new CriterionHasScoresError(
              `Критерият "${current.name}" има въведени оценки и точките му не могат да бъдат променяни`,
            );
          }
        }
        await criterionRepository.update(current.id, {
          maxPoints: crit.maxPoints,
          isAutomatic: crit.computed,
          position: index,
        });
      }
    } else {
      await criterionRepository.create({
        eventId,
        categoryId,
        subcategoryId: null,
        phaseId: null,
        name: crit.label,
        maxPoints: crit.maxPoints,
        isAutomatic: crit.computed,
        position: index,
      });
    }
  }

  // Remove criteria no longer in the template (rejects if scores exist).
  for (const criterion of existing) {
    if (!templateLabels.has(criterion.name)) {
      if (scoreRepository) {
        const scores = await scoreRepository.getAll({
          constraints: [{ field: "criterionId", operator: "eq", value: criterion.id }],
        });
        if (scores.length > 0) {
          throw new CriterionHasScoresError(
            `Критерият "${criterion.name}" има въведени оценки и не може да бъде премахнат`,
          );
        }
      }
      await criterionRepository.delete(criterion.id);
    }
  }

  return criterionRepository.listByEventCategory(eventId, categoryId);
}

export class EventCategoryNotFoundError extends DomainError {
  readonly status = 404 as const;

  constructor() {
    super("Категорията не е намерена в това събитие");
  }
}

/**
 * Replaces an event category's criteria with `criteria` (in order). Rows are
 * kept by label, so scores survive a reorder or an auto/jury flip; see
 * {@link syncCriteriaFn}.
 */
export async function setEventCategoryCriteriaFn(
  payload: { eventId: string; categoryId: string; criteria: ScoreCriterion[] },
  dependencies: {
    categoryRepository: CategoryRepository;
    criterionRepository: CriterionRepository;
    scoreRepository: ScoreRepository;
  },
): Promise<ScoreCriterion[]> {
  const category = await dependencies.categoryRepository.get(payload.categoryId);
  if (!category || category.eventId !== payload.eventId) {
    throw new EventCategoryNotFoundError();
  }
  const criteria = await syncCriteriaFn(payload, dependencies);
  return criteria.map((c) => ({
    label: c.name,
    maxPoints: c.maxPoints,
    computed: c.isAutomatic,
  }));
}
