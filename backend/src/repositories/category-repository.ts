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
    listByEventType(eventTypeId: string) {
      return base.getAll({
        constraints: [
          { field: "eventTypeId", operator: "eq", value: eventTypeId },
        ],
      });
    },
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    findByTypeAndSlug(eventTypeId: string, slug: string) {
      return base.findOne([
        { field: "eventTypeId", operator: "eq", value: eventTypeId },
        { field: "slug", operator: "eq", value: slug },
      ]);
    },
  };
}
