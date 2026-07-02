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

// Create: start/end are required; the registration window is optional. Dates are
// coerced from ISO strings and stored in UTC (timestamptz).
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

// Update: every field optional (partial edit).
export const updateEventInputSchema = z.object({
  name: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  eventTypeId: z.uuid().nullish(),
  status: eventStatusSchema.optional(),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
  registrationOpensAt: z.coerce.date().nullish(),
  registrationClosesAt: z.coerce.date().nullish(),
});

export type UpdateEventInput = z.infer<typeof updateEventInputSchema>;
