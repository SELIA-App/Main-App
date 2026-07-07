import { z } from "zod";
import { baseEntitySchema } from "../base";

/** A round within an event (e.g. "standard", "top-n"). Criteria belong to a phase. */
export const phaseDataSchema = z.object({
  eventId: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int(),
});
export type PhaseData = z.infer<typeof phaseDataSchema>;

export const phaseSchema = baseEntitySchema.merge(phaseDataSchema);
export type Phase = z.infer<typeof phaseSchema>;

export const createPhaseInputSchema = z.object({
  eventId: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int().default(0),
});
export type CreatePhaseInput = z.infer<typeof createPhaseInputSchema>;

/** Create body: eventId comes from the path. */
export const createPhaseBodySchema = createPhaseInputSchema.omit({
  eventId: true,
});
export type CreatePhaseBody = z.infer<typeof createPhaseBodySchema>;

export const updatePhaseBodySchema = z.object({
  slug: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  order: z.number().int().optional(),
});
export type UpdatePhaseBody = z.infer<typeof updatePhaseBodySchema>;
