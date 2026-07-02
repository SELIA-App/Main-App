import { z } from "zod";
import { baseEntitySchema } from "./base";

export const subcategoryDataSchema = z.object({
  categoryId: z.uuid(),
  name: z.string().min(1),
  minGrade: z.number().int().nullable(),
  maxGrade: z.number().int().nullable(),
});
export type SubcategoryData = z.infer<typeof subcategoryDataSchema>;

export const subcategorySchema = baseEntitySchema.merge(subcategoryDataSchema);
export type Subcategory = z.infer<typeof subcategorySchema>;

export const createSubcategoryInputSchema = z.object({
  categoryId: z.uuid(),
  name: z.string().min(1),
  minGrade: z.number().int().nullish(),
  maxGrade: z.number().int().nullish(),
});
export type CreateSubcategoryInput = z.infer<
  typeof createSubcategoryInputSchema
>;

/** Create body: categoryId comes from the path. */
export const createSubcategoryBodySchema = createSubcategoryInputSchema.omit({
  categoryId: true,
});
export type CreateSubcategoryBody = z.infer<typeof createSubcategoryBodySchema>;

export const updateSubcategoryBodySchema = z.object({
  name: z.string().min(1).optional(),
  minGrade: z.number().int().nullish(),
  maxGrade: z.number().int().nullish(),
});
export type UpdateSubcategoryBody = z.infer<typeof updateSubcategoryBodySchema>;
