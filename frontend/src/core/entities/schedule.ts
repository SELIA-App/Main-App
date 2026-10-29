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
  /** Null when the Logto account can no longer be resolved. */
  name: string | null;
  task: string;
  /** Ids of the other entries this Owner is booked on at the same time. */
  overlapsWith: string[];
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
  /** Who wrote the entry last (at `updatedAt`); null before it was tracked. */
  updatedBy?: { subject: string; name: string | null } | null;
}

/** What a write did to an entry. Mirrors `SCHEDULE_ENTRY_CHANGE_ACTIONS` in the backend. */
export type ScheduleEntryChangeAction =
  | "created"
  | "copied"
  | "updated"
  | "moved"
  | "hidden"
  | "shown"
  | "withdrawn"
  | "restored"
  | "owners";

/** The fields a change can name. Mirrors `SCHEDULE_ENTRY_CHANGE_FIELDS` in the backend. */
export type ScheduleEntryChangeField =
  | "date"
  | "startTime"
  | "endTime"
  | "title"
  | "location"
  | "audiences"
  | "description"
  | "links"
  | "notes"
  | "owners";

/** One write in an entry's history (`GET …/entries/:entryId/history`). */
export interface ScheduleEntryHistoryItem {
  id: string;
  at: string;
  actorSubject: string;
  actorName: string | null;
  action: ScheduleEntryChangeAction;
  /** Audiences are codes; Owners are "Име — задача". */
  changes: {
    field: ScheduleEntryChangeField;
    from: string | string[] | null;
    to: string | string[] | null;
  }[];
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

/** What an Overlap warning names: the entry the same Owner is also booked on. */
export interface ScheduleOverlapRef {
  id: string;
  title: string;
  startTime: string | null;
  endTime: string | null;
}

/** One entry of „Моите задачи“ (`GET …/schedule/my-tasks`). */
export interface ScheduleMyTask {
  id: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  title: string;
  locationName: string | null;
  hidden: boolean;
  withdrawn: boolean;
  task: string;
  overlapsWith: ScheduleOverlapRef[];
}

export interface ScheduleMyTasksDay {
  date: string;
  dayLabel: string | null;
  entries: ScheduleMyTask[];
}

/** One run of busy time of an Owner; overlapping entries count once. */
export interface ScheduleBusyInterval {
  start: string;
  end: string;
  entryIds: string[];
}

export interface ScheduleWorkloadOwner {
  subject: string;
  name: string | null;
  totalMinutes: number;
  days: {
    date: string;
    totalMinutes: number;
    intervals: ScheduleBusyInterval[];
  }[];
}

/** One entry of another event's Schedule, as the copy picker lists it. */
export interface ScheduleCopySourceEntry {
  id: string;
  date: string;
  /** "Ден 0" … "Ден N" of the source event; null for other dates. */
  dayLabel: string | null;
  startTime: string | null;
  endTime: string | null;
  title: string;
  locationName: string | null;
  audiences: ScheduleAudience[];
  hidden: boolean;
}

/** `GET …/schedule/copy-source`: what can be copied from the source event. */
export interface ScheduleCopySource {
  entries: ScheduleCopySourceEntry[];
  locations: ScheduleLocationRef[];
}

/** `POST …/schedule/copy` body. */
export interface ScheduleCopyInput {
  sourceEventId: string;
  entryIds: string[];
  locationIds: string[];
}

/** `POST …/schedule/copy`: the counts of what was added. */
export interface ScheduleCopyResult {
  entries: number;
  locations: number;
}
