import { z } from "zod";
import { baseEntitySchema } from "./base";

export const categoryDataSchema = z.object({
  eventId: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
});

export type CategoryData = z.infer<typeof categoryDataSchema>;

export const categorySchema = baseEntitySchema.merge(categoryDataSchema);
export type Category = z.infer<typeof categorySchema>;

export const createCategoryInputSchema = categoryDataSchema;
export type CreateCategoryInput = z.infer<typeof createCategoryInputSchema>;

/** Create-category request body: eventId comes from the path. */
export const createCategoryBodySchema = categoryDataSchema.omit({
  eventId: true,
});
export type CreateCategoryBody = z.infer<typeof createCategoryBodySchema>;
