import type {
  Category,
  CategoryRepository,
  UpdateCategoryBody,
} from "../../core";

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
  return dependencies.categoryRepository.update(payload.id, payload.input);
}
