import { z } from "zod";
import { baseEntitySchema } from "./base";

/**
 * A category's label („Етикет“): one of the choices a participant makes at
 * registration when the category has labels (game-dev: design or concept). It
 * only helps the jury form groups; it has no effect on ranking and is never
 * shown there.
 */
export const categoryLabelDataSchema = z.object({
  categoryId: z.uuid(),
  name: z.string().min(1),
  sortOrder: z.number().int(),
});
export type CategoryLabelData = z.infer<typeof categoryLabelDataSchema>;

export const categoryLabelSchema = baseEntitySchema.merge(categoryLabelDataSchema);
export type CategoryLabel = z.infer<typeof categoryLabelSchema>;

export type CreateCategoryLabelInput = CategoryLabelData;

/** A label as category responses carry it (ordered by `sortOrder`). */
export const categoryLabelViewSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  sortOrder: z.number().int(),
});
export type CategoryLabelView = z.infer<typeof categoryLabelViewSchema>;

export function toCategoryLabelView(label: CategoryLabel): CategoryLabelView {
  return { id: label.id, name: label.name, sortOrder: label.sortOrder };
}

/** Most labels one category may have. */
export const MAX_CATEGORY_LABELS = 20;
/** Longest label name. */
export const MAX_CATEGORY_LABEL_NAME = 60;

/**
 * Body of `PUT /categories/:id/labels`: the category's whole list, in the
 * order it is shown. An entry with an `id` renames and moves that label; one
 * without is new; a label left out is removed.
 */
export const setCategoryLabelsBodySchema = z.object({
  labels: z
    .array(
      z.object({
        id: z.uuid().optional(),
        name: z
          .string()
          .trim()
          .min(1, "Името на етикета е задължително")
          .max(
            MAX_CATEGORY_LABEL_NAME,
            `Името на етикета не може да е по-дълго от ${MAX_CATEGORY_LABEL_NAME} символа`,
          ),
      }),
    )
    .max(MAX_CATEGORY_LABELS, `Най-много ${MAX_CATEGORY_LABELS} етикета`),
});
export type SetCategoryLabelsBody = z.infer<typeof setCategoryLabelsBodySchema>;
