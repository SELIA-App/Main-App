import type {
  CategoryLabelRepository,
  CategoryRepository,
  CategoryWithCriteria,
  CriterionRepository,
} from "../../core";
import { loadCriteriaForCategoriesFn } from "./loadCriteriaForCategoriesFn";

interface Payload {
  eventId: string;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategories">;
}

/**
 * Categories available for an event. Every event owns its category
 * configuration, copied from its event type at creation time.
 */
export async function listCategoriesByEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<CategoryWithCriteria[]> {
  return loadCriteriaForCategoriesFn(await dependencies.categoryRepository.listByEvent(payload.eventId), dependencies);
}
