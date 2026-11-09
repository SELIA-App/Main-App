import type {
  CategoryLabel,
  CategoryLabelRepository,
  CreateCategoryLabelInput,
  DatabaseService,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

/** Ids per `IN (...)` list, well under the driver's bind-parameter limit. */
const ID_CHUNK = 2000;

/** Shown order: the saved order, then by name so equal positions stay stable. */
export function compareCategoryLabels(a: CategoryLabel, b: CategoryLabel) {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "bg");
}

export function getCategoryLabelRepository(
  databaseService: DatabaseService,
): CategoryLabelRepository {
  const base = getGenericRepository<CategoryLabel, CreateCategoryLabelInput>(
    DatabaseTable.CATEGORY_LABELS,
    databaseService,
  );

  async function inChunks(field: "categoryId" | "id", values: string[]) {
    const found: CategoryLabel[] = [];
    for (let i = 0; i < values.length; i += ID_CHUNK) {
      found.push(
        ...(await base.getAll({
          constraints: [
            { field, operator: "in", value: values.slice(i, i + ID_CHUNK) },
          ],
        })),
      );
    }
    return found.sort(compareCategoryLabels);
  }

  return {
    ...base,
    async listByCategory(categoryId) {
      return (
        await base.getAll({
          constraints: [
            { field: "categoryId", operator: "eq", value: categoryId },
          ],
        })
      ).sort(compareCategoryLabels);
    },
    listByCategories(categoryIds) {
      return inChunks("categoryId", [...new Set(categoryIds)]);
    },
    listByIds(ids) {
      return inChunks("id", [...new Set(ids)]);
    },
  };
}
