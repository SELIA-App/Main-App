import type {
  CreateSubcategoryInput,
  DatabaseService,
  Subcategory,
  SubcategoryRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getSubcategoryRepository(
  databaseService: DatabaseService,
): SubcategoryRepository {
  const base = getGenericRepository<Subcategory, CreateSubcategoryInput>(
    DatabaseTable.SUBCATEGORIES,
    databaseService,
  );

  return {
    ...base,
    listByCategory(categoryId: string) {
      return base.getAll({
        constraints: [
          { field: "categoryId", operator: "eq", value: categoryId },
        ],
        orderBy: { field: "minGrade", direction: "asc" },
      });
    },
  };
}
