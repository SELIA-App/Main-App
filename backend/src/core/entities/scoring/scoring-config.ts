import { z } from "zod";
import { baseEntitySchema } from "../base";

/**
 * Per-(event, category[, subcategory]) scoring settings: how many jury make a
 * result official (`maxExaminers`) and the optional advancement cutoff
 * (`topN`). `pointStep` is still stored but no longer bounds a score: jury
 * values take any one decimal (`app/scoring/pointsPrecision.ts`).
 */
export const eventScoringConfigDataSchema = z.object({
  eventId: z.uuid(),
  categoryId: z.uuid(),
  subcategoryId: z.uuid().nullable(),
  pointStep: z.number().positive(),
  maxExaminers: z.number().int().min(0),
  topN: z.number().int().positive().nullable(),
});
export type EventScoringConfigData = z.infer<
  typeof eventScoringConfigDataSchema
>;

export const eventScoringConfigSchema = baseEntitySchema.merge(
  eventScoringConfigDataSchema,
);
export type EventScoringConfig = z.infer<typeof eventScoringConfigSchema>;

export const createEventScoringConfigInputSchema = z.object({
  eventId: z.uuid(),
  categoryId: z.uuid(),
  subcategoryId: z.uuid().nullish(),
  pointStep: z.number().positive().default(0.5),
  maxExaminers: z.number().int().min(0).default(2),
  topN: z.number().int().positive().nullish(),
});
export type CreateEventScoringConfigInput = z.infer<
  typeof createEventScoringConfigInputSchema
>;

/** Upsert body: eventId comes from the path; scope + settings in the body. */
export const upsertEventScoringConfigBodySchema =
  createEventScoringConfigInputSchema.omit({ eventId: true });
export type UpsertEventScoringConfigBody = z.infer<
  typeof upsertEventScoringConfigBodySchema
>;
