import { z } from "zod";
import { baseEntitySchema } from "./base";

export const eventStatusSchema = z.enum(["draft", "open", "closed"]);
export type EventStatus = z.infer<typeof eventStatusSchema>;

export const eventDataSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  eventTypeId: z.uuid().nullable(),
  status: eventStatusSchema,
  startsAt: z.date().nullable(),
  endsAt: z.date().nullable(),
  registrationOpensAt: z.date().nullable(),
  registrationClosesAt: z.date().nullable(),
});

export type EventData = z.infer<typeof eventDataSchema>;

export const eventSchema = baseEntitySchema.merge(eventDataSchema);
export type Event = z.infer<typeof eventSchema>;

// Create (repository input): start/end are required; the registration window is
// optional. Dates are coerced from ISO strings and stored in UTC (timestamptz).
// `slug` is server-generated from the name — see `createEventBodySchema`.
export const createEventInputSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  eventTypeId: z.uuid().nullish(),
  status: eventStatusSchema.optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  registrationOpensAt: z.coerce.date().nullish(),
  registrationClosesAt: z.coerce.date().nullish(),
});

export type CreateEventInput = z.infer<typeof createEventInputSchema>;

/**
 * Create-event request body: slug is derived from the name, not supplied.
 * The two optional `copy…FromEventId` fields name the events to clone hotel
 * inventory and scoring setup from — independently, so they may differ.
 * Omitted/null means start empty; nothing is copied implicitly.
 */
export const createEventBodySchema = createEventInputSchema
  .omit({ slug: true })
  .extend({
    copyHotelsFromEventId: z.uuid().nullish(),
    copyScoringFromEventId: z.uuid().nullish(),
  });
export type CreateEventBody = z.infer<typeof createEventBodySchema>;

// Update: every field optional (partial edit). Slug is not user-editable — it is
// regenerated from the name when the name changes. Event type is immutable once created.
export const updateEventInputSchema = z.object({
  name: z.string().min(1).optional(),
  status: eventStatusSchema.optional(),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
  registrationOpensAt: z.coerce.date().nullish(),
  registrationClosesAt: z.coerce.date().nullish(),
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
