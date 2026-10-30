import { z } from "zod";
import { baseEntitySchema } from "./base";

/**
 * The Schedule module (ADR 0004): one Schedule per event, made of Locations
 * and ScheduleEntries, edited live. The limits below are mirrored by CHECK
 * constraints in the migration; keep the two in sync.
 */
export const SCHEDULE_LIMITS = {
  title: 300,
  description: 4000,
  notes: 4000,
  links: 20,
  task: 500,
  locationName: 100,
  owners: 50,
} as const;

/** Who an entry is for. An empty set of Audiences means everyone. */
export const SCHEDULE_AUDIENCES = [
  "students",
  "teachers",
  "parents",
  "chaperones",
  "jury",
  "staff",
] as const;
export const scheduleAudienceSchema = z.enum(SCHEDULE_AUDIENCES);
export type ScheduleAudience = z.infer<typeof scheduleAudienceSchema>;

/** Wall-clock `HH:MM` (Europe/Sofia); an entry never crosses midnight. */
export const scheduleClockSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Часът трябва да е във формат ЧЧ:ММ");

/** A calendar date, `YYYY-MM-DD`. */
export const scheduleDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Датата трябва да е във формат ГГГГ-ММ-ДД")
  .refine(
    (value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
      new Date(`${value}T00:00:00Z`).toISOString().startsWith(value),
    "Невалидна дата",
  );

/** `http`/`https` only, so a link can never run script when it is rendered. */
export const scheduleLinkSchema = z
  .string()
  .max(2000)
  .refine((value) => {
    try {
      const { protocol } = new URL(value);
      return protocol === "http:" || protocol === "https:";
    } catch {
      return false;
    }
  }, "Връзката трябва да е http или https адрес");

// --- Stored rows -------------------------------------------------------------

export const scheduleDataSchema = z.object({
  eventId: z.uuid(),
  visible: z.boolean(),
  timelineLocked: z.boolean(),
});
export const scheduleSchema = baseEntitySchema.merge(scheduleDataSchema);
export type Schedule = z.infer<typeof scheduleSchema>;
export type CreateScheduleInput = Pick<Schedule, "eventId">;

export const scheduleLocationDataSchema = z.object({
  scheduleId: z.uuid(),
  name: z.string().min(1).max(SCHEDULE_LIMITS.locationName),
  sortOrder: z.number().int(),
});
export const scheduleLocationSchema = baseEntitySchema.merge(
  scheduleLocationDataSchema,
);
export type ScheduleLocation = z.infer<typeof scheduleLocationSchema>;
export type CreateScheduleLocationInput = z.infer<
  typeof scheduleLocationDataSchema
>;

export const scheduleEntryDataSchema = z.object({
  scheduleId: z.uuid(),
  date: scheduleDateSchema,
  /** As Postgres returns a `time` (`HH:MM:SS`); the views trim it to `HH:MM`. */
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  title: z.string(),
  locationId: z.uuid().nullable(),
  audiences: z.array(scheduleAudienceSchema),
  description: z.string(),
  notes: z.string(),
  links: z.array(z.string()),
  hidden: z.boolean(),
  /** Null while the entry has never been visible. */
  shownAt: z.date().nullable(),
  changedAt: z.date().nullable(),
  withdrawnAt: z.date().nullable(),
  /** Logto subject of whoever wrote the entry last; null before it was tracked. */
  updatedBy: z.string().nullable(),
});
export const scheduleEntrySchema = baseEntitySchema.merge(
  scheduleEntryDataSchema,
);
export type ScheduleEntry = z.infer<typeof scheduleEntrySchema>;
export type CreateScheduleEntryInput = z.infer<typeof scheduleEntryDataSchema>;

/** An Owner of an entry, with the Task they have in it. */
export const scheduleEntryOwnerSchema = z.object({
  entryId: z.uuid(),
  ownerSubject: z.string(),
  task: z.string().max(SCHEDULE_LIMITS.task),
  sortOrder: z.number().int(),
});
export type ScheduleEntryOwner = z.infer<typeof scheduleEntryOwnerSchema>;

/** What a write did to an entry. */
export const SCHEDULE_ENTRY_CHANGE_ACTIONS = [
  "created",
  "copied",
  "updated",
  "moved",
  "hidden",
  "shown",
  "withdrawn",
  "restored",
  "owners",
] as const;
export const scheduleEntryChangeActionSchema = z.enum(SCHEDULE_ENTRY_CHANGE_ACTIONS);
export type ScheduleEntryChangeAction = z.infer<typeof scheduleEntryChangeActionSchema>;

/** The entry fields a change can name; `location` is the Location's name, `owners` its Owners. */
export const SCHEDULE_ENTRY_CHANGE_FIELDS = [
  "date",
  "startTime",
  "endTime",
  "title",
  "location",
  "audiences",
  "description",
  "links",
  "notes",
  "owners",
] as const;
export const scheduleEntryChangeFieldSchema = z.enum(SCHEDULE_ENTRY_CHANGE_FIELDS);
export type ScheduleEntryChangeField = z.infer<typeof scheduleEntryChangeFieldSchema>;

/**
 * One field as stored: its value before and after. Owners are stored as
 * `{ subject, task }[]` and named when the history is read.
 */
export const scheduleEntryFieldChangeSchema = z.object({
  field: scheduleEntryChangeFieldSchema,
  from: z.unknown(),
  to: z.unknown(),
});
export type ScheduleEntryFieldChange = z.infer<typeof scheduleEntryFieldChangeSchema>;

/** One write to an entry (`schedule_entry_changes`). */
export const scheduleEntryChangeSchema = z.object({
  id: z.uuid(),
  entryId: z.uuid(),
  actorSubject: z.string(),
  action: scheduleEntryChangeActionSchema,
  changes: z.array(scheduleEntryFieldChangeSchema),
  createdAt: z.date(),
});
export type ScheduleEntryChange = z.infer<typeof scheduleEntryChangeSchema>;
export type CreateScheduleEntryChangeInput = Pick<
  ScheduleEntryChange,
  "entryId" | "actorSubject" | "action" | "changes"
>;

// --- Request bodies ----------------------------------------------------------

/** The `updatedAt` the client last saw; a stale one is refused with a 409. */
const expectedUpdatedAtSchema = z.coerce.date();

const titleSchema = z
  .string()
  .trim()
  .min(1, "Заглавието е задължително")
  .max(SCHEDULE_LIMITS.title);
const audiencesSchema = z
  .array(scheduleAudienceSchema)
  .refine((list) => new Set(list).size === list.length, "Повтаряща се група");
const linksSchema = z.array(scheduleLinkSchema).max(SCHEDULE_LIMITS.links);

/** End needs a start, and comes after it. Applies when both are given. */
function timesInOrder(value: {
  startTime?: string | null;
  endTime?: string | null;
}): boolean {
  const { startTime, endTime } = value;
  if (endTime == null) return true;
  return startTime != null && endTime > startTime;
}
const TIME_ORDER_MESSAGE =
  "Краят трябва да е след началото, а начало е нужно, ако има край";

export const createScheduleEntryBodySchema = z
  .object({
    date: scheduleDateSchema,
    startTime: scheduleClockSchema.nullish(),
    endTime: scheduleClockSchema.nullish(),
    title: titleSchema,
    locationId: z.uuid().nullish(),
    audiences: audiencesSchema.default([]),
    description: z.string().max(SCHEDULE_LIMITS.description).default(""),
    notes: z.string().max(SCHEDULE_LIMITS.notes).default(""),
    links: linksSchema.default([]),
    hidden: z.boolean().default(false),
  })
  .refine(timesInOrder, TIME_ORDER_MESSAGE);
export type CreateScheduleEntryBody = z.infer<
  typeof createScheduleEntryBodySchema
>;

export const updateScheduleEntryBodySchema = z
  .object({
    expectedUpdatedAt: expectedUpdatedAtSchema,
    date: scheduleDateSchema.optional(),
    startTime: scheduleClockSchema.nullish(),
    endTime: scheduleClockSchema.nullish(),
    title: titleSchema.optional(),
    locationId: z.uuid().nullish(),
    audiences: audiencesSchema.optional(),
    description: z.string().max(SCHEDULE_LIMITS.description).optional(),
    notes: z.string().max(SCHEDULE_LIMITS.notes).optional(),
    links: linksSchema.optional(),
  })
  // Only checkable here when both ends are in the body; the use-case checks
  // the result against the stored times.
  .refine(
    ({ startTime, endTime }) =>
      endTime == null ||
      startTime === undefined ||
      timesInOrder({ startTime, endTime }),
    TIME_ORDER_MESSAGE,
  );
export type UpdateScheduleEntryBody = z.infer<
  typeof updateScheduleEntryBodySchema
>;

/** A drag in the timeline: the new date and times, nothing else. */
export const moveScheduleEntryBodySchema = z
  .object({
    expectedUpdatedAt: expectedUpdatedAtSchema,
    date: scheduleDateSchema,
    startTime: scheduleClockSchema.nullable(),
    endTime: scheduleClockSchema.nullable(),
  })
  .refine(timesInOrder, TIME_ORDER_MESSAGE);
export type MoveScheduleEntryBody = z.infer<typeof moveScheduleEntryBodySchema>;

export const setScheduleEntryHiddenBodySchema = z.object({
  expectedUpdatedAt: expectedUpdatedAtSchema,
  hidden: z.boolean(),
});
export type SetScheduleEntryHiddenBody = z.infer<
  typeof setScheduleEntryHiddenBodySchema
>;

export const setScheduleDayHiddenBodySchema = z.object({
  hidden: z.boolean(),
});
export type SetScheduleDayHiddenBody = z.infer<
  typeof setScheduleDayHiddenBodySchema
>;

/** Withdraw and purge carry the `updatedAt` in the query (DELETE has no body). */
export const scheduleEntryGuardQuerySchema = z.object({
  expectedUpdatedAt: expectedUpdatedAtSchema,
});
export const restoreScheduleEntryBodySchema = scheduleEntryGuardQuerySchema;

export const setScheduleEntryOwnersBodySchema = z.object({
  expectedUpdatedAt: expectedUpdatedAtSchema,
  owners: z
    .array(
      z.object({
        subject: z.string().min(1),
        task: z.string().trim().max(SCHEDULE_LIMITS.task).default(""),
      }),
    )
    .max(SCHEDULE_LIMITS.owners)
    .refine(
      (list) => new Set(list.map((o) => o.subject)).size === list.length,
      "Повтарящ се отговорник",
    ),
});
export type SetScheduleEntryOwnersBody = z.infer<
  typeof setScheduleEntryOwnersBodySchema
>;

export const updateScheduleBodySchema = z
  .object({
    visible: z.boolean().optional(),
    timelineLocked: z.boolean().optional(),
  })
  .refine(
    (value) => value.visible !== undefined || value.timelineLocked !== undefined,
    "Няма какво да се промени",
  );
export type UpdateScheduleBody = z.infer<typeof updateScheduleBodySchema>;

const locationNameSchema = z
  .string()
  .trim()
  .min(1, "Името е задължително")
  .max(SCHEDULE_LIMITS.locationName);

export const createScheduleLocationBodySchema = z.object({
  name: locationNameSchema,
  sortOrder: z.number().int().optional(),
});
export type CreateScheduleLocationBody = z.infer<
  typeof createScheduleLocationBodySchema
>;

export const updateScheduleLocationBodySchema = z.object({
  name: locationNameSchema.optional(),
  sortOrder: z.number().int().optional(),
});
export type UpdateScheduleLocationBody = z.infer<
  typeof updateScheduleLocationBodySchema
>;

// --- Views (what a reader gets) ---------------------------------------------

/** "ново" or "променено"; absent when no mark is currently shown. */
export const scheduleMarkSchema = z.enum(["new", "changed"]);
export type ScheduleMark = z.infer<typeof scheduleMarkSchema>;

/** An Owner of an entry, as Staff see it. */
export const scheduleOwnerViewSchema = z.object({
  subject: z.string(),
  /** From the Logto directory; null when the subject is not known there. */
  name: z.string().nullable(),
  task: z.string(),
  /**
   * Ids of the other entries on the same date where this Owner is also an
   * Owner, both are timed, and their times overlap. Withdrawn entries are left out.
   */
  overlapsWith: z.array(z.uuid()),
});
export type ScheduleOwnerView = z.infer<typeof scheduleOwnerViewSchema>;

export const scheduleEntryViewSchema = z.object({
  id: z.uuid(),
  date: scheduleDateSchema,
  startTime: scheduleClockSchema.nullable(),
  endTime: scheduleClockSchema.nullable(),
  title: z.string(),
  locationId: z.uuid().nullable(),
  locationName: z.string().nullable(),
  audiences: z.array(scheduleAudienceSchema),
  description: z.string(),
  links: z.array(z.string()),
  mark: scheduleMarkSchema.nullable(),
  /** Set once the entry is withdrawn ("отпада"); shown until its date passes. */
  withdrawnAt: z.date().nullable(),
  /** The value to send back as `expectedUpdatedAt` on the next write. */
  updatedAt: z.date(),
  /** Staff only from here on; omitted for every other reader. */
  hidden: z.boolean().optional(),
  notes: z.string().optional(),
  owners: z.array(scheduleOwnerViewSchema).optional(),
  /** Who wrote the entry last (with `updatedAt`); null before it was tracked. */
  updatedBy: z
    .object({ subject: z.string(), name: z.string().nullable() })
    .nullable()
    .optional(),
});
export type ScheduleEntryView = z.infer<typeof scheduleEntryViewSchema>;

/** A field value in the history: text, a list (audiences, links, Owners) or nothing. */
const historyValueSchema = z.union([z.string(), z.array(z.string()), z.null()]);

/** One write in an entry's history, as Staff read it. */
export const scheduleEntryHistoryItemSchema = z.object({
  id: z.uuid(),
  at: z.date(),
  actorSubject: z.string(),
  /** From the Logto directory; null when the account is not known there. */
  actorName: z.string().nullable(),
  action: scheduleEntryChangeActionSchema,
  /** Audiences are codes; Owners are "Име — задача". */
  changes: z.array(
    z.object({
      field: scheduleEntryChangeFieldSchema,
      from: historyValueSchema,
      to: historyValueSchema,
    }),
  ),
});
export type ScheduleEntryHistoryItem = z.infer<typeof scheduleEntryHistoryItemSchema>;

export const scheduleDayViewSchema = z.object({
  date: scheduleDateSchema,
  /** "Ден 0" … "Ден N"; null for every other date. */
  label: z.string().nullable(),
  /** The date lies outside the Schedule's period (the event's dates moved). */
  outOfPeriod: z.boolean(),
  entries: z.array(scheduleEntryViewSchema),
});
export type ScheduleDayView = z.infer<typeof scheduleDayViewSchema>;

export const scheduleViewSchema = z.object({
  id: z.uuid().nullable(),
  eventId: z.uuid(),
  visible: z.boolean(),
  timelineLocked: z.boolean(),
  /** Null when the event has no dates yet. */
  period: z.object({ from: scheduleDateSchema, to: scheduleDateSchema }).nullable(),
  /** Staff see everything; a juror gets the read-only, filtered view. */
  staff: z.boolean(),
  canEdit: z.boolean(),
  /** The Schedule's Locations; Staff only (others get names on the entries). */
  locations: z.array(
    scheduleLocationSchema.pick({ id: true, name: true, sortOrder: true }),
  ),
  days: z.array(scheduleDayViewSchema),
});
export type ScheduleView = z.infer<typeof scheduleViewSchema>;

/** A Location with how many entries use it. */
export const scheduleLocationUsageSchema = scheduleLocationSchema.extend({
  usage: z.number().int(),
});
export type ScheduleLocationUsage = z.infer<typeof scheduleLocationUsageSchema>;

/** A person an entry's Owner can be (Staff, from the Logto directory; not stored here). */
export const scheduleStaffSchema = z.object({
  subject: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  username: z.string().nullable(),
});
export type ScheduleStaff = z.infer<typeof scheduleStaffSchema>;

// --- Staff tools: "Моите задачи" and the workload ---------------------------

/** An entry another entry of the same Owner overlaps, as listed under "Моите задачи". */
export const scheduleOverlapRefSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  startTime: scheduleClockSchema.nullable(),
  endTime: scheduleClockSchema.nullable(),
});
export type ScheduleOverlapRef = z.infer<typeof scheduleOverlapRefSchema>;

/** One of the caller's own entries, as Staff see it. */
export const scheduleTaskEntrySchema = z.object({
  id: z.uuid(),
  date: scheduleDateSchema,
  startTime: scheduleClockSchema.nullable(),
  endTime: scheduleClockSchema.nullable(),
  title: z.string(),
  locationName: z.string().nullable(),
  hidden: z.boolean(),
  /** Withdrawn ("отпада"); listed until the entry's date has passed. */
  withdrawn: z.boolean(),
  /** The caller's Task in the entry. */
  task: z.string(),
  overlapsWith: z.array(scheduleOverlapRefSchema),
});
export type ScheduleTaskEntry = z.infer<typeof scheduleTaskEntrySchema>;

export const scheduleTaskDaySchema = z.object({
  date: scheduleDateSchema,
  /** "Ден 0" … "Ден N"; null for every other date. */
  dayLabel: z.string().nullable(),
  entries: z.array(scheduleTaskEntrySchema),
});
export type ScheduleTaskDay = z.infer<typeof scheduleTaskDaySchema>;

/** `GET …/schedule/my-tasks`: the caller's entries, by date, untimed first. */
export const scheduleMyTasksSchema = z.object({
  days: z.array(scheduleTaskDaySchema),
});
export type ScheduleMyTasks = z.infer<typeof scheduleMyTasksSchema>;

/** Optional `date` filter for the workload. */
export const scheduleWorkloadQuerySchema = z.object({
  date: scheduleDateSchema.optional(),
});

/** A busy block of an Owner's day: overlapping or touching entries merged. */
export const scheduleBusyIntervalSchema = z.object({
  start: scheduleClockSchema,
  end: scheduleClockSchema,
  entryIds: z.array(z.uuid()),
});

export const scheduleWorkloadDaySchema = z.object({
  date: scheduleDateSchema,
  totalMinutes: z.number().int(),
  intervals: z.array(scheduleBusyIntervalSchema),
});

export const scheduleWorkloadOwnerSchema = z.object({
  subject: z.string(),
  name: z.string().nullable(),
  totalMinutes: z.number().int(),
  days: z.array(scheduleWorkloadDaySchema),
});

/** `GET …/schedule/workload`: busy time per Owner, shared time counted once. */
export const scheduleWorkloadSchema = z.object({
  owners: z.array(scheduleWorkloadOwnerSchema),
});
export type ScheduleWorkload = z.infer<typeof scheduleWorkloadSchema>;

/**
 * The Portal's Schedule (`GET /me/events/:eventId/schedule`): one tab per
 * view. "mine" is the caller's own Audiences; "students" is what the students
 * see, offered to everyone who is not a student.
 */
export const portalScheduleTabSchema = z.object({
  key: z.enum(["mine", "students"]),
  label: z.string(),
  days: z.array(scheduleDayViewSchema),
});
export type PortalScheduleTab = z.infer<typeof portalScheduleTabSchema>;

export const portalScheduleSchema = z.object({
  tabs: z.array(portalScheduleTabSchema),
});
export type PortalSchedule = z.infer<typeof portalScheduleSchema>;
// --- Copy from another event -------------------------------------------------

/** `GET …/schedule/copy-source?sourceEventId=`. */
export const scheduleCopySourceQuerySchema = z.object({
  sourceEventId: z.uuid(),
});

/** One entry of the source Schedule, as the copy picker lists it (withdrawn ones are left out). */
export const scheduleCopySourceEntrySchema = z.object({
  id: z.uuid(),
  date: scheduleDateSchema,
  /** "Ден 0" … "Ден N" of the source event; null for every other date. */
  dayLabel: z.string().nullable(),
  startTime: scheduleClockSchema.nullable(),
  endTime: scheduleClockSchema.nullable(),
  title: z.string(),
  locationName: z.string().nullable(),
  audiences: z.array(scheduleAudienceSchema),
  hidden: z.boolean(),
});
export type ScheduleCopySourceEntry = z.infer<typeof scheduleCopySourceEntrySchema>;

/** `GET …/schedule/copy-source`: what can be copied from the source event. */
export const scheduleCopySourceSchema = z.object({
  entries: z.array(scheduleCopySourceEntrySchema),
  locations: z.array(
    scheduleLocationSchema.pick({ id: true, name: true, sortOrder: true }),
  ),
});
export type ScheduleCopySource = z.infer<typeof scheduleCopySourceSchema>;

/** `POST …/schedule/copy`: only ever adds; the ids are the source event's. */
export const copyScheduleBodySchema = z.object({
  sourceEventId: z.uuid(),
  entryIds: z.array(z.uuid()).max(500).default([]),
  locationIds: z.array(z.uuid()).max(100).default([]),
});
export type CopyScheduleBody = z.infer<typeof copyScheduleBodySchema>;

/** What a copy added: the entries, and the Locations that were new to the target. */
export const scheduleCopyResultSchema = z.object({
  entries: z.number().int(),
  locations: z.number().int(),
});
export type ScheduleCopyResult = z.infer<typeof scheduleCopyResultSchema>;
