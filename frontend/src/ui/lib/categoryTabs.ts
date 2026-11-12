/**
 * The scoring module's tabs: one per age group of a category that has them,
 * else one for the category. A group category is worked on as a whole, so it
 * stays one tab.
 */
export interface CategoryTab {
  key: string;
  label: string;
  categoryId: string;
  /** null: the whole category. */
  subcategoryId: string | null;
}

export const categoryTabKey = (categoryId: string, subcategoryId: string | null) =>
  `${categoryId}:${subcategoryId ?? ""}`;

export function categoryTabs(
  categories: readonly { id: string; name: string; isGroup?: boolean }[],
  subcategories: readonly { id: string; name: string; categoryId: string }[],
): CategoryTab[] {
  return categories.flatMap((c): CategoryTab[] => {
    const divisions = c.isGroup
      ? []
      : subcategories.filter((s) => s.categoryId === c.id);
    return divisions.length === 0
      ? [{ key: categoryTabKey(c.id, null), label: c.name, categoryId: c.id, subcategoryId: null }]
      : divisions.map((s) => ({
          key: categoryTabKey(c.id, s.id),
          label: `${c.name} · ${s.name}`,
          categoryId: c.id,
          subcategoryId: s.id,
        }));
  });
}

/** Whether a participation in this category and age group belongs on the tab. */
export const isInTab = (
  tab: CategoryTab,
  categoryId: string | null,
  subcategoryId: string | null,
) =>
  tab.categoryId === categoryId &&
  (tab.subcategoryId === null || tab.subcategoryId === subcategoryId);
