import type {
  CategoryRepository,
  Criterion,
  CriterionRepository,
  ScoreRepository,
} from "../../core";
import { CriterionHasScoresError } from "./criteriaFns";

interface Deps {
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  scoreRepository?: ScoreRepository;
}

/**
 * Bridge between the admin-facing `category.scoreTemplate` (a JSON list of
 * criteria, edited in Catalog) and the relational `criteria` rows the scoring
 * engine reads. Idempotently reconciles the event+category criteria to match the
 * category's template — matched by label — creating/updating/removing rows, then
 * returns the current criteria.
 *
 * Criterion identity is the label within an (event, category). Renaming a label
 * is treated as remove+add (its scores are dropped by cascade); adjusting points
 * or the auto/jury flag preserves the row and its scores.
 */
export async function syncEventCategoryCriteriaFn(
  payload: { eventId: string; categoryId: string },
  { categoryRepository, criterionRepository, scoreRepository }: Deps,
): Promise<Criterion[]> {
  const { eventId, categoryId } = payload;
  const category = await categoryRepository.get(categoryId);

  const existing = await criterionRepository.listByEventCategory(
    eventId,
    categoryId,
  );

  // No template = this category isn't managed via scoreTemplate; leave any
  // existing criteria untouched (don't wipe rows created another way).
  if (!category?.scoreTemplate) return existing;
  const template = category.scoreTemplate.criteria;
  const byLabel = new Map(existing.map((c) => [c.name, c]));
  const templateLabels = new Set(template.map((c) => c.label));

  // Upsert each template criterion (keyed by label).
  for (const [index, crit] of template.entries()) {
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
