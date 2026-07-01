import type { CreateEventInput, Event } from "../../entities/event";
import type { GenericRepository } from "./generic-repository";

export interface EventRepository
  extends GenericRepository<Event, CreateEventInput> {
  findBySlug(slug: string): Promise<Event | null>;
}
