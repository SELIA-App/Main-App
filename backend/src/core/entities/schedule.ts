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

export const scheduleOwnerViewSchema = z.object({
  subject: z.string(),
  task: z.string(),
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
});
export type ScheduleEntryView = z.infer<typeof scheduleEntryViewSchema>;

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
