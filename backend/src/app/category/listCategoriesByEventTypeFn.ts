import type { CategoryRepository, CategoryWithCriteria, CriterionRepository } from "../../core";
import { loadCriteriaForCategoriesFn } from "./loadCriteriaForCategoriesFn";

interface Payload {
  eventTypeId: string;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
}

export async function listCategoriesByEventTypeFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<CategoryWithCriteria[]> {
  return loadCriteriaForCategoriesFn(await dependencies.categoryRepository.listByEventType(payload.eventTypeId), dependencies);
}
