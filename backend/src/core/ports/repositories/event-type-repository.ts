import type {
  CreateEventTypeInput,
  EventType,
} from "../../entities/event-type";
import type { GenericRepository } from "./generic-repository";

export interface EventTypeRepository
  extends GenericRepository<EventType, CreateEventTypeInput> {
  findByName(name: string): Promise<EventType | null>;
}
