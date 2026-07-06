import { z } from "zod";
import { baseEntitySchema } from "./base";

/**
 * A single scoring criterion. `computed` criteria are filled automatically by
 * the scoring service (e.g. correctness); non-computed ones require manual jury
 * input. `minScore` is an optional threshold (e.g. a pass mark).
 */
export const scoreCriterionSchema = z.object({
  label: z.string().min(1),
  maxPoints: z.number().nonnegative(),
  computed: z.boolean(),
  minScore: z.number().nullish(),
});
export type ScoreCriterion = z.infer<typeof scoreCriterionSchema>;

/** Structured scoring config for a category: a list of criteria (mixed auto/manual). */
export const scoreTemplateSchema = z.object({
  criteria: z.array(scoreCriterionSchema),
});
export type ScoreTemplate = z.infer<typeof scoreTemplateSchema>;

export const categoryDataSchema = z.object({
  // A category is owned by a type (template) or an event (per-event copy).
  eventTypeId: z.uuid().nullable(),
  eventId: z.uuid().nullable(),
  name: z.string().min(1),
  slug: z.string().min(1),
  scoreTemplate: scoreTemplateSchema.nullable(),
});
export type CategoryData = z.infer<typeof categoryDataSchema>;

export const categorySchema = baseEntitySchema.merge(categoryDataSchema);
export type Category = z.infer<typeof categorySchema>;

export const createCategoryInputSchema = z.object({
  eventTypeId: z.uuid().nullish(),
  eventId: z.uuid().nullish(),
  name: z.string().min(1),
  slug: z.string().min(1),
  scoreTemplate: scoreTemplateSchema.nullish(),
});
export type CreateCategoryInput = z.infer<typeof createCategoryInputSchema>;

/**
 * Create-category request body: the owner (type or event) comes from the path
 * and the slug is generated from the name — so only name + scoring are supplied.
 */
export const createCategoryBodySchema = createCategoryInputSchema.omit({
  eventTypeId: true,
  eventId: true,
  slug: true,
});
export type CreateCategoryBody = z.infer<typeof createCategoryBodySchema>;

/** Update-category request body (partial). Slug is regenerated from the name. */
export const updateCategoryBodySchema = z.object({
  name: z.string().min(1).optional(),
  scoreTemplate: scoreTemplateSchema.nullish(),
});
export type UpdateCategoryBody = z.infer<typeof updateCategoryBodySchema>;
