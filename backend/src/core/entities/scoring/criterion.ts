import { z } from "zod";
import { baseEntitySchema } from "../base";

/**
 * A scored criterion, scoped to an event + category (optionally a subcategory
 * and/or phase). `isAutomatic` criteria are filled by external services
 * (Git Gate / Moodle) rather than by jury members.
 */
export const criterionDataSchema = z.object({
  eventId: z.uuid().nullable(),
  categoryId: z.uuid(),
  subcategoryId: z.uuid().nullable(),
  phaseId: z.uuid().nullable(),
  name: z.string().min(1),
  maxPoints: z.number().positive(),
  isAutomatic: z.boolean(),
  position: z.number().int(),
});
export type CriterionData = z.infer<typeof criterionDataSchema>;

export const criterionSchema = baseEntitySchema.merge(criterionDataSchema);
export type Criterion = z.infer<typeof criterionSchema>;

export const createCriterionInputSchema = z.object({
  eventId: z.uuid().nullable(),
  categoryId: z.uuid(),
  subcategoryId: z.uuid().nullish(),
  phaseId: z.uuid().nullish(),
  name: z.string().min(1),
  maxPoints: z.number().positive(),
  isAutomatic: z.boolean().default(false),
  position: z.number().int().default(0),
});
export type CreateCriterionInput = z.infer<typeof createCriterionInputSchema>;

/** Create body: eventId comes from the path. */
export const createCriterionBodySchema = createCriterionInputSchema.omit({
  eventId: true,
});
export type CreateCriterionBody = z.infer<typeof createCriterionBodySchema>;

export const updateCriterionBodySchema = z.object({
  subcategoryId: z.uuid().nullish(),
  phaseId: z.uuid().nullish(),
  name: z.string().min(1).optional(),
  maxPoints: z.number().positive().optional(),
  isAutomatic: z.boolean().optional(),
  position: z.number().int().optional(),
});
export type UpdateCriterionBody = z.infer<typeof updateCriterionBodySchema>;
