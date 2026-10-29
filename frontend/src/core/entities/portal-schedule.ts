import type { Principal } from "./participant";
import type { ScheduleDayView } from "./schedule";

/**
 * The Portal's Schedule (`GET /me/events/:eventId/schedule`). Mirrors
 * `portalScheduleSchema` in `backend/src/core/entities/schedule.ts`.
 */
export interface PortalScheduleTab {
  /** "mine": the caller's own Audiences; "students": what the students see. */
  key: "mine" | "students";
  label: string;
  days: ScheduleDayView[];
}

export interface PortalSchedule {
  tabs: PortalScheduleTab[];
}

/** `GET /me`: the principal and the active-contest hint. */
export interface MeSummary {
  principal: Principal;
  /** The event whose Schedule the Portal should open, or null. */
  activeScheduleEventId: string | null;
}
