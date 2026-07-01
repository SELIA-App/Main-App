import type {
  Category,
  CategoryRepository,
  CreateCategoryInput,
} from "../../core";

interface Dependencies {
  categoryRepository: CategoryRepository;
}

export async function createCategoryFn(
  payload: CreateCategoryInput,
  dependencies: Dependencies,
): Promise<Category> {
  return dependencies.categoryRepository.create(payload);
}
