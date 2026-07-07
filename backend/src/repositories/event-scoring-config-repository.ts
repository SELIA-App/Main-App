import type {
  CreateEventScoringConfigInput,
  DatabaseService,
  EventScoringConfig,
  EventScoringConfigRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getEventScoringConfigRepository(
  databaseService: DatabaseService,
): EventScoringConfigRepository {
  const base = getGenericRepository<
    EventScoringConfig,
    CreateEventScoringConfigInput
  >(DatabaseTable.EVENT_SCORING_CONFIGS, databaseService);

  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    async findScope(
      eventId: string,
      categoryId: string,
      subcategoryId: string | null,
    ) {
      // Filter the (event, category) set in memory so the null-subcategory
      // (category-level) scope matches correctly rather than via `= NULL`.
      const configs = await base.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          { field: "categoryId", operator: "eq", value: categoryId },
        ],
      });
      return (
        configs.find((c) => (c.subcategoryId ?? null) === subcategoryId) ?? null
      );
    },
  };
}
