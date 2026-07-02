import type { Category, CategoryRepository } from "../../core";

interface Payload {
  eventTypeId: string;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
}

export function listCategoriesByEventTypeFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category[]> {
  return dependencies.categoryRepository.listByEventType(payload.eventTypeId);
}
