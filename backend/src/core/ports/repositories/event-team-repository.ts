import type { EventTeamMember } from "../../entities/event-team";

/** The Event team: one row per member of an event. */
export interface EventTeamRepository {
  /** Oldest first. */
  listByEvent(eventId: string): Promise<EventTeamMember[]>;
  /** Adds the subjects not on the team yet; existing members are left alone. */
  add(eventId: string, subjects: string[], addedBy: string): Promise<void>;
  remove(eventId: string, subject: string): Promise<void>;
}
