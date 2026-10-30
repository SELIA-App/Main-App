import type {
  Category,
  CategoryRepository,
  CategoryWithCriteria,
  CriterionRepository,
  PhaseRepository,
  ScoreRepository,
  UpdateCategoryBody,
} from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";
import { syncCriteriaFn } from "../scoring/syncCriteria";

interface Payload {
  id: string;
  input: UpdateCategoryBody;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  phaseRepository: PhaseRepository;
  scoreRepository?: ScoreRepository;
}

export async function updateCategoryFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<CategoryWithCriteria | null> {
  const { categoryRepository } = dependencies;

  const current = await categoryRepository.get(payload.id);
  if (!current) return null;

  const { criteria: criteriaInput, ...fields } = payload.input;
  const criteria = criteriaInput
    ? await syncCriteriaFn({
        eventId: current.eventId,
        categoryId: current.id,
        criteria: criteriaInput,
      }, dependencies)
    : await dependencies.criterionRepository.listByEventCategory(current.eventId, current.id);

  const patch: Partial<Category> = { ...fields };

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

  const category = await categoryRepository.update(payload.id, patch);

  return category == null ? null : {
    ...category,
    criteria: criteria.map(c => ({ label: c.name, maxPoints: c.maxPoints, computed: c.isAutomatic, phaseId: c.phaseId }))
  };
}
