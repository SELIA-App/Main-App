import type { CategoryRepository } from "../../core";

interface Dependencies {
  categoryRepository: CategoryRepository;
}

export async function deleteCategoryFn(
  payload: { id: string },
  dependencies: Dependencies,
): Promise<void> {
  await dependencies.categoryRepository.delete(payload.id);
}
