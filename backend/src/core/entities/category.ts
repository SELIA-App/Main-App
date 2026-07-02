import { z } from "zod";
import { baseEntitySchema } from "./base";

/** Opaque scoring config consumed by the scoring service; not interpreted here. */
export const scoreTemplateSchema = z.record(z.string(), z.unknown());
export type ScoreTemplate = z.infer<typeof scoreTemplateSchema>;

export const categoryDataSchema = z.object({
  eventTypeId: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  scoreTemplate: scoreTemplateSchema.nullable(),
});
export type CategoryData = z.infer<typeof categoryDataSchema>;

export const categorySchema = baseEntitySchema.merge(categoryDataSchema);
export type Category = z.infer<typeof categorySchema>;

export const createCategoryInputSchema = z.object({
  eventTypeId: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  scoreTemplate: scoreTemplateSchema.nullish(),
});
export type CreateCategoryInput = z.infer<typeof createCategoryInputSchema>;

/** Create-category request body: eventTypeId comes from the path. */
export const createCategoryBodySchema = createCategoryInputSchema.omit({
  eventTypeId: true,
});
export type CreateCategoryBody = z.infer<typeof createCategoryBodySchema>;

/** Update-category request body (partial). */
export const updateCategoryBodySchema = z.object({
  name: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  scoreTemplate: scoreTemplateSchema.nullish(),
});
export type UpdateCategoryBody = z.infer<typeof updateCategoryBodySchema>;
