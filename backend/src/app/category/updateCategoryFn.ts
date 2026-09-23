import type {
  Category,
  CategoryRepository,
  CriterionRepository,
  ScoreRepository,
  UpdateCategoryBody,
} from "../../core";
import { CriterionHasScoresError } from "../scoring/criteriaFns";
import { slugify, uniqueSlug } from "../../utils/slug";

interface Payload {
  id: string;
  input: UpdateCategoryBody;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
  criterionRepository?: CriterionRepository;
  scoreRepository?: ScoreRepository;
}

export async function updateCategoryFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category | null> {
  const { categoryRepository, criterionRepository, scoreRepository } = dependencies;

  const current = await categoryRepository.get(payload.id);
  if (!current) return null;

  // Reject modifying points or removing criteria from the scoreTemplate if they already have scores
  if (
    payload.input.scoreTemplate !== undefined &&
    criterionRepository &&
    scoreRepository
  ) {
    const existingCriteria = await criterionRepository.getAll({
      constraints: [{ field: "categoryId", operator: "eq", value: current.id }],
    });
    if (existingCriteria.length > 0) {
      const allCritIds = existingCriteria.map((c) => c.id);
      const scores = await scoreRepository.getAll({
        constraints: [{ field: "criterionId", operator: "in", value: allCritIds }],
      });

      if (scores.length > 0) {
        const scoredCritIds = new Set(scores.map((s) => s.criterionId));

        // 1. Reject removing or renaming criteria that have scores
        const newCriteria = payload.input.scoreTemplate?.criteria ?? [];
        const newLabels = new Set(newCriteria.map((c) => c.label));
        const removedCriteria = existingCriteria.filter(
          (c) => !newLabels.has(c.name) && scoredCritIds.has(c.id),
        );
        if (removedCriteria.length > 0) {
          throw new CriterionHasScoresError(
            `Критерият "${removedCriteria[0].name}" има въведени оценки и не може да бъде премахнат`,
          );
        }

        // 2. Reject modifying maxPoints or minScore on criteria that have scores
        const prevCriteriaMap = new Map(
          current.scoreTemplate?.criteria?.map((c) => [c.label, c]) ?? [],
        );
        for (const crit of newCriteria) {
          const existingCrit = existingCriteria.find((c) => c.name === crit.label);
          if (existingCrit && scoredCritIds.has(existingCrit.id)) {
            const prevTemplateCrit = prevCriteriaMap.get(crit.label);
            const prevMin = prevTemplateCrit?.minScore ?? null;
            const newMin = crit.minScore ?? null;
            const minChanged = prevMin !== newMin;
            const maxChanged =
              existingCrit.maxPoints !== crit.maxPoints ||
              (prevTemplateCrit !== undefined && prevTemplateCrit.maxPoints !== crit.maxPoints);

            if (maxChanged || minChanged) {
              throw new CriterionHasScoresError(
                `Критерият "${crit.label}" има въведени оценки и точките му (мин/макс) не могат да бъдат променяни`,
              );
            }
          }
        }
      }
    }
  }

  const patch: Partial<Category> = { ...payload.input };

  // Slugs aren't user-editable: regenerate from the name when it changes,
  // unique within the same owner (type or event), excluding this category.
  if (payload.input.name && payload.input.name !== current.name) {
    const siblings = current.eventId
      ? await categoryRepository.listByEvent(current.eventId)
      : current.eventTypeId
        ? await categoryRepository.listByEventType(current.eventTypeId)
        : [];
    const taken = new Set(
      siblings.filter((c) => c.id !== current.id).map((c) => c.slug),
    );

    patch.slug = await uniqueSlug(slugify(payload.input.name), async (candidate) =>
      taken.has(candidate),
    );
  }

  return categoryRepository.update(payload.id, patch);
}
