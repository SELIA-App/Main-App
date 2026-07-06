import type { Category, CategoryRepository } from "../../core";

interface Payload {
  eventId: string;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
}

/**
 * Categories OWNED by this event (its own copies) — no fallback to type
 * defaults. Admin uses this to tell whether an event is "customized" or still
 * "using defaults".
 */
export function listOwnedCategoriesFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category[]> {
  return dependencies.categoryRepository.listByEvent(payload.eventId);
}
