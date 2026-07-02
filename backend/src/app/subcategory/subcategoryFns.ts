import type {
  CreateSubcategoryInput,
  Subcategory,
  SubcategoryRepository,
  UpdateSubcategoryBody,
} from "../../core";

interface Dependencies {
  subcategoryRepository: SubcategoryRepository;
}

export function listSubcategoriesByCategoryFn(
  payload: { categoryId: string },
  dependencies: Dependencies,
): Promise<Subcategory[]> {
  return dependencies.subcategoryRepository.listByCategory(payload.categoryId);
}

export function createSubcategoryFn(
  input: CreateSubcategoryInput,
  dependencies: Dependencies,
): Promise<Subcategory> {
  return dependencies.subcategoryRepository.create(input);
}

export function updateSubcategoryFn(
  payload: { id: string; input: UpdateSubcategoryBody },
  dependencies: Dependencies,
): Promise<Subcategory | null> {
  return dependencies.subcategoryRepository.update(payload.id, payload.input);
}

export async function deleteSubcategoryFn(
  payload: { id: string },
  dependencies: Dependencies,
): Promise<void> {
  await dependencies.subcategoryRepository.delete(payload.id);
}
