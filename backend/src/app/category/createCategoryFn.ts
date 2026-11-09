import type {
  CategoryLabelRepository,
  CategoryRepository,
  CategoryWithCriteria,
  CreateCategoryInput,
  ParticipationRepository,
  SetCategoryLabelsBody,
} from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";
import { setCategoryLabelsFn } from "./categoryLabelFns";
import { InvalidRequiredCategoryError } from "./updateCategoryFn";

type CreateCategoryPayload = Omit<CreateCategoryInput, "slug"> & {
  labels?: SetCategoryLabelsBody["labels"];
};

interface Dependencies {
  categoryRepository: CategoryRepository;
  categoryLabelRepository: CategoryLabelRepository;
  participationRepository: Pick<ParticipationRepository, "getAll">;
}

/**
 * Creates a category owned by a type (default template) or an event (per-event
 * copy). The slug is generated from the name and made unique within that owner
 * — callers never supply it. Run it in a unit of work: the category and its
 * labels are saved together.
 */
export async function createCategoryFn(
  payload: CreateCategoryPayload,
  dependencies: Dependencies,
): Promise<CategoryWithCriteria> {
  const { categoryRepository } = dependencies;

  const siblings = payload.eventId
    ? await categoryRepository.listByEvent(payload.eventId)
    : payload.eventTypeId
      ? await categoryRepository.listByEventType(payload.eventTypeId)
      : [];
  const taken = new Set(siblings.map((c) => c.slug));

  const { labels, ...fields } = payload;
  // A new category is required by no other, so it cannot close a circle.
  if (
    fields.requiresCategoryId &&
    !siblings.some((c) => c.id === fields.requiresCategoryId)
  ) {
    throw new InvalidRequiredCategoryError(
      fields.eventId
        ? "Изискваната категория трябва да е от същото състезание"
        : "Изискваната категория трябва да е от същия вид състезание",
    );
  }

  const slug = await uniqueSlug(slugify(payload.name), async (candidate) =>
    taken.has(candidate),
  );

  const category = await categoryRepository.create({ ...fields, slug });
  const savedLabels = labels?.length
    ? await setCategoryLabelsFn(
        { categoryId: category.id, input: { labels } },
        dependencies,
      )
    : null;
  return { ...category, criteria: [], labels: savedLabels ?? [] };
}
