/**
 * Categories a person can take as their main one. Additional-only categories
 * are added by staff on site and are never offered where a main category is
 * chosen. Lists of all categories (filters, statistics, scoring) do not use
 * this.
 */
export function mainCategories<T extends { additionalOnly?: boolean }>(
  categories: readonly T[],
): T[] {
  return categories.filter((c) => !c.additionalOnly);
}
