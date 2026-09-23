import type { Category, CategoryRepository } from "../../core";

interface Payload {
  eventId: string;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
}

/**
 * Categories available for an event. Every event owns its category
 * configuration, copied from its event type at creation time.
 */
export async function listCategoriesByEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category[]> {
  return dependencies.categoryRepository.listByEvent(payload.eventId);
}
