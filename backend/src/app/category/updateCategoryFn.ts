import {
  DomainError,
  type Category,
  type CategoryLabelRepository,
  type CategoryRepository,
  toCategoryLabelView,
  type CategoryWithCriteria,
  type CriterionRepository,
  type PhaseRepository,
  type ScoreRepository,
  type UpdateCategoryBody,
} from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";
import { syncCriteriaFn } from "../scoring/syncCriteria";

/** The „requires“ setting names a category it cannot name. */
export class InvalidRequiredCategoryError extends DomainError {
  readonly status = 400 as const;
}

interface Payload {
  id: string;
  input: UpdateCategoryBody;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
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
  if (fields.requiresCategoryId) {
    await assertRequiredCategoryAllowed(current, fields.requiresCategoryId, categoryRepository);
  }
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

  if (category == null) return null;
  const labels = await dependencies.categoryLabelRepository.listByCategory(category.id);
  return {
    ...category,
    labels: labels.map(toCategoryLabelView),
    criteria: criteria.map(c => ({ label: c.name, maxPoints: c.maxPoints, computed: c.isAutomatic, phaseId: c.phaseId }))
  };
}

/**
 * The required category must be another category of the same owner: of the
 * same event, or, for a template (an event type's category), of the same
 * event type — templates of different types are unrelated, and the setting is
 * remapped to the event's own category when the template is copied. A chain
 * that leads back to the category itself would make all of them unobtainable.
 */
async function assertRequiredCategoryAllowed(
  category: Category,
  requiredId: string,
  categoryRepository: Pick<CategoryRepository, "get">,
): Promise<void> {
  if (requiredId === category.id) {
    throw new InvalidRequiredCategoryError(
      "Категорията не може да изисква сама себе си",
    );
  }
  const required = await categoryRepository.get(requiredId);
  const sameOwner =
    required &&
    (category.eventId
      ? required.eventId === category.eventId
      : required.eventTypeId !== null &&
        required.eventTypeId === category.eventTypeId);
  if (!required || !sameOwner) {
    throw new InvalidRequiredCategoryError(
      category.eventId
        ? "Изискваната категория трябва да е от същото състезание"
        : "Изискваната категория трябва да е от същия вид състезание",
    );
  }
  const seen = new Set<string>([category.id]);
  for (
    let next: Category | null = required;
    next?.requiresCategoryId;
    next = await categoryRepository.get(next.requiresCategoryId)
  ) {
    if (seen.has(next.requiresCategoryId)) {
      throw new InvalidRequiredCategoryError(
        "Изискванията между категориите не могат да образуват кръг",
      );
    }
    seen.add(next.requiresCategoryId);
  }
}
