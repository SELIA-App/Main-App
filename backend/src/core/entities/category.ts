import { z } from "zod";
import { baseEntitySchema } from "./base";

/**
 * A single scoring criterion. `computed` criteria are filled automatically by
 * the scoring service (e.g. correctness); non-computed ones require manual jury
 * input. `phaseId` ties it to one phase of the event (null: every phase); a
 * type's template criteria have none. Label + phase identify a criterion.
 */
export const scoreCriterionSchema = z.object({
  label: z.string().min(1),
  maxPoints: z.number().nonnegative(),
  computed: z.boolean(),
  phaseId: z.uuid().nullable().default(null),
});
export type ScoreCriterion = z.infer<typeof scoreCriterionSchema>;

/** Structured scoring config for a category: a list of criteria (mixed auto/manual). */
export const criteriaSchema = z.array(scoreCriterionSchema);
export type CriteriaTemplate = z.infer<typeof criteriaSchema>;

export const categoryDataSchema = z.object({
  // A category is owned by a type (template) or an event (per-event copy).
  eventTypeId: z.uuid().nullable(),
  eventId: z.uuid().nullable(),
  name: z.string().min(1),
  slug: z.string().min(1),
  /**
   * Scored by Participant group: each juror scores the group once and every
   * member gets those scores (ADR 0013). Individual by default.
   */
  isGroup: z.boolean().default(false),
  /** The most members a group may have; null: no limit. */
  maxGroupSize: z.number().int().positive().nullable().default(null),
  /** Until when groups can be formed and changed; after it the scoring admin only. */
  groupFormingDeadline: z.date().nullable().default(null),
});
export type CategoryData = z.infer<typeof categoryDataSchema>;

export const categorySchema = categoryDataSchema.merge(baseEntitySchema);
export type Category = z.infer<typeof categorySchema>;

export const categoryWithCriteriaSchema = categorySchema.merge(z.object({
  criteria: criteriaSchema
}));
export type CategoryWithCriteria = z.infer<typeof categoryWithCriteriaSchema>;

export const createCategoryInputSchema = z.object({
  eventTypeId: z.uuid().nullish(),
  eventId: z.uuid().nullish(),
  name: z.string().min(1),
  slug: z.string().min(1)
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
  /** Omitted = criteria unchanged. */
  criteria: criteriaSchema.optional(),
});
export type UpdateCategoryBody = z.infer<typeof updateCategoryBodySchema>;

/** Body of `PUT /events/:eventId/categories/:categoryId/criteria`. */
export const setCategoryCriteriaBodySchema = z.object({ criteria: criteriaSchema });
export type SetCategoryCriteriaBody = z.infer<typeof setCategoryCriteriaBodySchema>;

/** Body of `PUT /events/:eventId/categories/:categoryId/grouping` (Оценяване → Настройка). */
export const setCategoryGroupingBodySchema = z.object({
  isGroup: z.boolean(),
  maxGroupSize: z.number().int().min(2).nullable(),
  groupFormingDeadline: z.iso.datetime({ offset: true }).nullable(),
});
export type SetCategoryGroupingBody = z.infer<typeof setCategoryGroupingBodySchema>;
