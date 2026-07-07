import type {
  CreateEventScoringConfigInput,
  EventScoringConfig,
} from "../../entities/scoring/scoring-config";
import type { GenericRepository } from "./generic-repository";

export interface EventScoringConfigRepository
  extends GenericRepository<EventScoringConfig, CreateEventScoringConfigInput> {
  listByEvent(eventId: string): Promise<EventScoringConfig[]>;
  /** The config for an exact scope, or null. `subcategoryId` null = category-level. */
  findScope(
    eventId: string,
    categoryId: string,
    subcategoryId: string | null,
  ): Promise<EventScoringConfig | null>;
}
