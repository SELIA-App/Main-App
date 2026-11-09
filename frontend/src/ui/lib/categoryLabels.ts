/**
 * Labels („Етикети“) of a category: what a participant picks at registration
 * when the category has them. They only help the jury form groups; nothing
 * here is used by the ranking.
 */

export interface LabelLike {
  id: string;
  name: string;
}

interface CategoryWithLabels {
  id: string;
  labels?: readonly LabelLike[];
}

/** The labels of the chosen category, in shown order (none when it has none or no category is chosen). */
export function labelsOfCategory(
  categories: readonly CategoryWithLabels[],
  categoryId: string | null | undefined,
): readonly LabelLike[] {
  if (!categoryId) return [];
  return categories.find((c) => c.id === categoryId)?.labels ?? [];
}

/**
 * The label to keep after the category changes: the choice is cleared, because
 * a label belongs to one category. Kept only when it still is one of the new
 * category's labels (the category did not change).
 */
export function labelAfterCategoryChange(
  categories: readonly CategoryWithLabels[],
  categoryId: string | null | undefined,
  labelId: string | null | undefined,
): string {
  if (!labelId) return "";
  return labelsOfCategory(categories, categoryId).some((l) => l.id === labelId)
    ? labelId
    : "";
}

/** The picker is required (and shown) only when the chosen category has labels. */
export function labelRequired(
  categories: readonly CategoryWithLabels[],
  categoryId: string | null | undefined,
): boolean {
  return labelsOfCategory(categories, categoryId).length > 0;
}

/** What to send as the label: the choice when it is one of the category's labels, otherwise nothing (a stale choice from a saved draft is dropped). */
export function labelToSend(
  categories: readonly CategoryWithLabels[],
  categoryId: string | null | undefined,
  labelId: string | null | undefined,
): string | null {
  if (!labelId) return null;
  return labelsOfCategory(categories, categoryId).some((l) => l.id === labelId)
    ? labelId
    : null;
}

/** The message for a missing label, or null when nothing is missing. */
export function labelMissingMessage(
  categories: readonly CategoryWithLabels[],
  categoryId: string | null | undefined,
  labelId: string | null | undefined,
): string | null {
  return labelRequired(categories, categoryId) && !labelId
    ? "Изберете етикет"
    : null;
}

/** Filter value meaning every label, and the one meaning no label. */
export const ALL_LABELS = "__all__";
export const NO_LABEL = "__none__";

/** The label names of a board row: a person's own, or a group's members'. */
export function boardRowLabelNames(row: {
  categoryLabelName?: string | null;
  group?: { members: readonly { categoryLabelName?: string | null }[] } | null;
}): (string | null)[] {
  return row.group
    ? row.group.members.map((m) => m.categoryLabelName ?? null)
    : [row.categoryLabelName ?? null];
}

/** The distinct label names on a board, in the order they first appear. */
export function boardLabelNames(
  rows: readonly Parameters<typeof boardRowLabelNames>[0][],
): string[] {
  const names = new Set<string>();
  for (const row of rows) {
    for (const name of boardRowLabelNames(row)) if (name) names.add(name);
  }
  return [...names];
}

/** Whether a person with this label name passes the label filter. */
export function matchesLabelFilter(
  labelName: string | null | undefined,
  filter: string,
): boolean {
  if (filter === ALL_LABELS) return true;
  if (filter === NO_LABEL) return !labelName;
  return labelName === filter;
}

/**
 * The mix of a group by label, e.g. „3 Дизайн · 2 Концепция“. Labels come in
 * the category's order; people without a label are counted last as „без
 * етикет“ and only when the group has someone with one (a category without
 * labels has no mix).
 */
export function labelMix(
  names: readonly (string | null | undefined)[],
  order: readonly string[],
): string {
  const counts = new Map<string, number>();
  let without = 0;
  for (const name of names) {
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    else without += 1;
  }
  if (counts.size === 0) return "";
  const known = order.filter((name) => counts.has(name));
  const unknown = [...counts.keys()].filter((name) => !order.includes(name));
  const parts = [...known, ...unknown].map((name) => `${counts.get(name)} ${name}`);
  if (without > 0) parts.push(`${without} без етикет`);
  return parts.join(" · ");
}

/** One row of the list edited in the category dialog. */
export interface LabelDraft {
  /** Absent for a label that is new. */
  id?: string;
  name: string;
}

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("bg") === b.trim().toLocaleLowerCase("bg");

/** What is wrong with the list, or null: an empty name, or the same name twice. */
export function labelDraftError(draft: readonly LabelDraft[]): string | null {
  for (const [index, label] of draft.entries()) {
    if (!label.name.trim()) return "Името на етикета е задължително";
    if (draft.slice(0, index).some((other) => sameName(other.name, label.name))) {
      return `Етикетът „${label.name.trim()}“ се повтаря`;
    }
  }
  return null;
}

/** The list as saved: names trimmed, the order of the list kept. */
export function labelDraftBody(draft: readonly LabelDraft[]): LabelDraft[] {
  return draft.map((label) => ({
    ...(label.id ? { id: label.id } : {}),
    name: label.name.trim(),
  }));
}

/** Whether the list differs from the saved labels (names, order, additions, removals). */
export function labelDraftChanged(
  draft: readonly LabelDraft[],
  saved: readonly LabelLike[],
): boolean {
  if (draft.length !== saved.length) return true;
  return draft.some(
    (label, index) =>
      label.id !== saved[index]!.id || label.name.trim() !== saved[index]!.name,
  );
}

/** The list with the entry at `from` moved to `to` (unchanged when out of range). */
export function moveLabel<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return [...list];
  }
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}
