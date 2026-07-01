import type { Category, CategoryRepository } from "../../core";

interface Payload {
  eventId: string;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
}

export async function listCategoriesByEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category[]> {
  return dependencies.categoryRepository.listByEvent(payload.eventId);
}
