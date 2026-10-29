/**
 * The Schedule module as the SPA reads it (`GET /events/:eventId/schedule`).
 * Mirrors `backend/src/core/entities/schedule.ts`; timestamps are ISO strings.
 */
export const SCHEDULE_AUDIENCES = [
  "students",
  "teachers",
  "parents",
  "chaperones",
  "jury",
  "staff",
] as const;
export type ScheduleAudience = (typeof SCHEDULE_AUDIENCES)[number];

export const SCHEDULE_AUDIENCE_LABELS: Record<ScheduleAudience, string> = {
  students: "Ученици",
  teachers: "Учители",
  parents: "Родители",
  chaperones: "Придружители",
  jury: "Жури",
  staff: "Екип",
};

/** Field limits; keep equal to `SCHEDULE_LIMITS` in the backend. */
export const SCHEDULE_LIMITS = {
  title: 300,
  description: 4000,
  notes: 4000,
  links: 20,
  task: 500,
  owners: 50,
  locationName: 100,
} as const;

export interface ScheduleOwnerView {
  subject: string;
  task: string;
}

export interface ScheduleEntryView {
  id: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** `HH:MM`. */
  startTime: string | null;
  endTime: string | null;
  title: string;
  locationId: string | null;
  locationName: string | null;
  audiences: ScheduleAudience[];
  description: string;
  links: string[];
  /** "ново" / "променено"; null when no mark is currently shown. */
  mark: "new" | "changed" | null;
  withdrawnAt: string | null;
  /** Sent back as `expectedUpdatedAt` on the next write. */
  updatedAt: string;
  /** Staff only from here on. */
  hidden?: boolean;
  notes?: string;
  owners?: ScheduleOwnerView[];
}

export interface ScheduleDayView {
  date: string;
  /** "Ден 0" … "Ден N"; null for any other date. */
  label: string | null;
  outOfPeriod: boolean;
  entries: ScheduleEntryView[];
}

export interface ScheduleLocationRef {
  id: string;
  name: string;
  sortOrder: number;
}

export interface ScheduleView {
  id: string | null;
  eventId: string;
  visible: boolean;
  timelineLocked: boolean;
  period: { from: string; to: string } | null;
  staff: boolean;
  canEdit: boolean;
  locations: ScheduleLocationRef[];
  days: ScheduleDayView[];
}

/** A Location with how many entries use it. */
export interface ScheduleLocationUsage extends ScheduleLocationRef {
  usage: number;
}

export interface ScheduleEntryInput {
  date: string;
  startTime: string | null;
  endTime: string | null;
  title: string;
  locationId: string | null;
  audiences: ScheduleAudience[];
  description: string;
  notes: string;
  links: string[];
}

/** A Staff member an entry's Owner can be (`GET …/schedule/staff`). */
export interface ScheduleStaffMember {
  subject: string;
  name: string | null;
  email: string | null;
  username: string | null;
}

/** One Owner with their Task, as sent to `PUT …/entries/:entryId/owners`. */
export interface ScheduleOwnerInput {
  subject: string;
  task: string;
}

/** The new date and times of a dragged entry. */
export interface ScheduleMoveInput {
  date: string;
  startTime: string | null;
  endTime: string | null;
}
