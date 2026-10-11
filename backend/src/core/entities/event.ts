import { z } from "zod";
import { baseEntitySchema } from "./base";

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * An event's slug, chosen by the admin: lowercase Latin letters, digits and
 * single hyphens, no hyphen at either end (e.g. `2026-spring`). It must
 * not look like a UUID — routes that take an event "id or slug" would read it
 * as an id. Mirrored in the SPA's `eventSlugSchema`; keep the two in sync.
 */
export const eventSlugSchema = z
  .string()
  .trim()
  .min(1, "Краткият адрес е задължителен")
  .max(80, "Краткият адрес може да е най-много 80 символа")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Краткият адрес може да съдържа само малки латински букви, цифри и единични тирета (без тире в началото и края)",
  )
  .refine((slug) => !UUID_SHAPE.test(slug), "Краткият адрес не може да е UUID");

/**
 * A short label for tight spots — today only the accommodation console's top
 * bar. Every event has one: events that predate it got the first 10 characters
 * of their name (migration 0019).
 */
export const eventShortNameSchema = z
  .string()
  .trim()
  .min(1, "Краткото име е задължително")
  .max(10, "Краткото име може да е най-много 10 символа");

export const eventStatusSchema = z.enum(["draft", "open", "closed"]);
export type EventStatus = z.infer<typeof eventStatusSchema>;

export const eventDataSchema = z.object({
  name: z.string().min(1),
  shortName: z.string().min(1),
  slug: z.string().min(1),
  eventTypeId: z.uuid().nullable(),
  status: eventStatusSchema,
  startsAt: z.date().nullable(),
  endsAt: z.date().nullable(),
  registrationOpensAt: z.date().nullable(),
  registrationClosesAt: z.date().nullable(),
  /** Selected scoring phase; null means no current phase is selected. */
  currentPhaseId: z.uuid().nullable(),
});

export type EventData = z.infer<typeof eventDataSchema>;

export const eventSchema = baseEntitySchema.merge(eventDataSchema);
export type Event = z.infer<typeof eventSchema>;

// Create (repository input): start/end are required; the registration window is
// optional. Dates are coerced from ISO strings and stored in UTC (timestamptz).
// `slug` is chosen by the admin (see `eventSlugSchema`) and must be unique.
export const createEventInputSchema = z.object({
  name: z.string().min(1),
  shortName: eventShortNameSchema,
  slug: eventSlugSchema,
  eventTypeId: z.uuid().nullish(),
  status: eventStatusSchema.optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  registrationOpensAt: z.coerce.date().nullish(),
  registrationClosesAt: z.coerce.date().nullish(),
});

export type CreateEventInput = z.infer<typeof createEventInputSchema>;

/**
 * Create-event request body. The two optional `copy…FromEventId` fields name
 * the events to clone hotel inventory and scoring setup from — independently,
 * so they may differ. Omitted/null means start empty; nothing is copied
 * implicitly.
 */
export const createEventBodySchema = createEventInputSchema.extend({
  copyHotelsFromEventId: z.uuid().nullish(),
  copyScoringFromEventId: z.uuid().nullish(),
});
export type CreateEventBody = z.infer<typeof createEventBodySchema>;

// Update: every field optional (partial edit). The slug changes only when it is
// sent — renaming the event leaves it alone. Event type is immutable once created.
export const updateEventInputSchema = z.object({
  name: z.string().min(1).optional(),
  shortName: eventShortNameSchema.optional(),
  slug: eventSlugSchema.optional(),
  status: eventStatusSchema.optional(),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
  registrationOpensAt: z.coerce.date().nullish(),
  registrationClosesAt: z.coerce.date().nullish(),
  currentPhaseId: z.uuid().nullish(),
});

export type UpdateEventInput = z.infer<typeof updateEventInputSchema>;

/**
 * Delete-event request body. The event name makes the caller deliberately
 * identify the destructive target; the reason is a second, mandatory pause in
 * the flow.
 */
export const deleteEventBodySchema = z.object({
  confirmationName: z.string().min(1),
  deletionReason: z.string().trim().min(10).max(500),
});

export type DeleteEventBody = z.infer<typeof deleteEventBodySchema>;
