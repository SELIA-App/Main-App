import type {
  Category,
  CategoryRepository,
  UpdateCategoryBody,
} from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";

interface Payload {
  id: string;
  input: UpdateCategoryBody;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
}

export async function updateCategoryFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category | null> {
  const { categoryRepository } = dependencies;

  const patch: Partial<Category> = { ...payload.input };

  // Slugs aren't user-editable: regenerate from the name when it changes,
  // unique within the same owner (type or event), excluding this category.
  if (payload.input.name) {
    const current = await categoryRepository.get(payload.id);
    if (!current) return null;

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
