import type {
  Category,
  CategoryRepository,
  CreateCategoryInput,
  DatabaseService,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getCategoryRepository(
  databaseService: DatabaseService,
): CategoryRepository {
  const base = getGenericRepository<Category, CreateCategoryInput>(
    DatabaseTable.CATEGORIES,
    databaseService,
  );

  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    findByEventAndSlug(eventId: string, slug: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "slug", operator: "eq", value: slug },
      ]);
    },
  };
}
