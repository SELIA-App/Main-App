import type {
  CreateEventInput,
  DatabaseService,
  Event,
  EventRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getEventRepository(
  databaseService: DatabaseService,
): EventRepository {
  const base = getGenericRepository<Event, CreateEventInput>(
    DatabaseTable.EVENTS,
    databaseService,
  );

  return {
    ...base,
    findBySlug(slug: string) {
      return base.findOne([{ field: "slug", operator: "eq", value: slug }]);
    },
  };
}
