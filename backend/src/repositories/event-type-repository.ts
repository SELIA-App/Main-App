import type {
  CreateEventTypeInput,
  DatabaseService,
  EventType,
  EventTypeRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getEventTypeRepository(
  databaseService: DatabaseService,
): EventTypeRepository {
  const base = getGenericRepository<EventType, CreateEventTypeInput>(
    DatabaseTable.EVENT_TYPES,
    databaseService,
  );

  return {
    ...base,
    findByName(name: string) {
      return base.findOne([{ field: "name", operator: "eq", value: name }]);
    },
  };
}
