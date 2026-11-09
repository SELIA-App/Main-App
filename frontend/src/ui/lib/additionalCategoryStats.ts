/**
 * Internal statistics: one line per additional category with the number of
 * people who take part in it. The main categories are counted elsewhere, as
 * they always were; a person counts once in each category they are in, and
 * categories hidden from public data are shown here too.
 */
export interface AdditionalCategoryLine {
  label: string;
  value: number;
}

export function additionalCategoryLines(
  rows: readonly { registration: { additionalCategories?: { id: string }[] } }[],
  categories: readonly { id: string; name: string; additionalOnly?: boolean }[],
): AdditionalCategoryLine[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const category of new Set(
      (row.registration.additionalCategories ?? []).map((c) => c.id),
    )) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
  }
  return categories
    .filter((category) => category.additionalOnly || counts.has(category.id))
    .map((category) => ({ label: category.name, value: counts.get(category.id) ?? 0 }))
    .sort((a, b) => a.label.localeCompare(b.label, "bg"));
}
