import type {
  CreateCriterionInput,
  Criterion,
  CriterionRepository,
  DatabaseService,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getCriterionRepository(
  databaseService: DatabaseService,
): CriterionRepository {
  const base = getGenericRepository<Criterion, CreateCriterionInput>(
    DatabaseTable.CRITERIA,
    databaseService,
  );

  return {
    ...base,
    listByEvent(eventId: string | null) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "position", direction: "asc" },
      });
    },
    listByEventCategory(eventId: string | null, categoryId: string) {
      return base.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          { field: "categoryId", operator: "eq", value: categoryId },
        ],
        orderBy: { field: "position", direction: "asc" },
      });
    },
  };
}
