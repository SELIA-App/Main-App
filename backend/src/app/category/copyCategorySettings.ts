import type { Category, CategoryRepository } from "../../core";

/**
 * The settings of a category that are not its name and slug and that travel
 * with it when it is copied between events or from a template: the group
 * settings and the multi-category ones. `requiresCategoryId` is not among them
 * because it names a category of the source and has to be remapped to the
 * copy's own (see {@link remapRequiredCategory}).
 */
export function copiedCategorySettings(
  category: Pick<
    Category,
    | "isGroup"
    | "maxGroupSize"
    | "groupFormingDeadline"
    | "additionalOnly"
    | "hiddenFromPublic"
    | "allowedRoles"
  >,
) {
  return {
    isGroup: category.isGroup,
    maxGroupSize: category.maxGroupSize,
    groupFormingDeadline: category.groupFormingDeadline,
    additionalOnly: category.additionalOnly,
    hiddenFromPublic: category.hiddenFromPublic,
    allowedRoles: category.allowedRoles,
  };
}

/**
 * Points a copied category at the copy of the category its source requires.
 * `copyOf` maps a source category id to its copy; a requirement whose category
 * has no copy is dropped (null) and reported back.
 */
export async function remapRequiredCategory(
  source: Pick<Category, "requiresCategoryId">,
  copy: Pick<Category, "id" | "requiresCategoryId">,
  copyOf: ReadonlyMap<string, Pick<Category, "id">>,
  categoryRepository: Pick<CategoryRepository, "update">,
): Promise<{ dropped: boolean }> {
  const required = source.requiresCategoryId ?? null;
  const wanted = required ? (copyOf.get(required)?.id ?? null) : null;
  if (wanted !== (copy.requiresCategoryId ?? null)) {
    await categoryRepository.update(copy.id, { requiresCategoryId: wanted });
  }
  return { dropped: required !== null && wanted === null };
}
