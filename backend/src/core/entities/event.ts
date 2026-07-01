import { z } from "zod";
import { baseEntitySchema } from "./base";

export const eventStatusSchema = z.enum(["draft", "open", "closed"]);
export type EventStatus = z.infer<typeof eventStatusSchema>;

export const eventDataSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  status: eventStatusSchema,
  startsAt: z.date().nullable(),
  endsAt: z.date().nullable(),
});

export type EventData = z.infer<typeof eventDataSchema>;

export const eventSchema = baseEntitySchema.merge(eventDataSchema);
export type Event = z.infer<typeof eventSchema>;

export const createEventInputSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  status: eventStatusSchema.optional(),
  // Coerce so ISO date strings from JSON request bodies parse to Date.
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
});

export type CreateEventInput = z.infer<typeof createEventInputSchema>;
