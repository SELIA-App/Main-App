import type {
  CategoryRepository,
  CategoryWithCriteria,
  CreateCategoryInput,
} from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";

type CreateCategoryPayload = Omit<CreateCategoryInput, "slug">;

interface Dependencies {
  categoryRepository: CategoryRepository;
}

/**
 * Creates a category owned by a type (default template) or an event (per-event
 * copy). The slug is generated from the name and made unique within that owner
 * — callers never supply it.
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

  const slug = await uniqueSlug(slugify(payload.name), async (candidate) =>
    taken.has(candidate),
  );

  return { ...await categoryRepository.create({ ...payload, slug }), criteria: [], labels: [] };
}
