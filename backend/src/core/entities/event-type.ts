import { z } from "zod";
import { baseEntitySchema } from "./base";

export const eventTypeDataSchema = z.object({
  name: z.string().min(1),
});
export type EventTypeData = z.infer<typeof eventTypeDataSchema>;

export const eventTypeSchema = baseEntitySchema.merge(eventTypeDataSchema);
export type EventType = z.infer<typeof eventTypeSchema>;

export const createEventTypeInputSchema = eventTypeDataSchema;
export type CreateEventTypeInput = z.infer<typeof createEventTypeInputSchema>;

export const updateEventTypeInputSchema = z.object({
  name: z.string().min(1).optional(),
});
export type UpdateEventTypeInput = z.infer<typeof updateEventTypeInputSchema>;
