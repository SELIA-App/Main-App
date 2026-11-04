/**
 * `Разпределение`'s URL: its filters and grouping, so a view can be shared.
 * A value at its default is left out of the URL.
 */

export const GROUP_BY_KEYS = ["route", "choice", "routeChoice", "school", "none"] as const;
export type GroupBy = (typeof GROUP_BY_KEYS)[number];
export const DEFAULT_GROUP_BY: GroupBy = "routeChoice";

/** The columns the table can be sorted by; the sort applies within each group. */
export const SORT_KEYS = ["code", "name", "school", "city", "route", "status", "bus"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const DEFAULT_SORT_BY: SortKey = "name";

export interface AssignmentSearch {
  search?: string;
  busId?: string;
  /** „Само без автобус“. */
  withoutCoach?: boolean;
  /** Absent: {@link DEFAULT_GROUP_BY}. */
  groupBy?: GroupBy;
  /** „Оцвети различните по група“; only with a grouping. */
  mixedBuses?: boolean;
  /** Absent: {@link DEFAULT_SORT_BY}. */
  sortBy?: SortKey;
  /** Descending. */
  sortDesc?: boolean;
}

const text = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;
const flag = (value: unknown) => (value === true || value === "true" ? true : undefined);

export function validateAssignmentSearch(search: Record<string, unknown>): AssignmentSearch {
  const groupBy = GROUP_BY_KEYS.find((key) => key === search.groupBy);
  const sortBy = SORT_KEYS.find((key) => key === search.sortBy);
  return {
    search: text(search.search),
    busId: text(search.busId),
    withoutCoach: flag(search.withoutCoach),
    groupBy: groupBy === DEFAULT_GROUP_BY ? undefined : groupBy,
    mixedBuses: flag(search.mixedBuses),
    sortBy: sortBy === DEFAULT_SORT_BY ? undefined : sortBy,
    sortDesc: flag(search.sortDesc),
  };
}

/** `search` with `patch` applied, the defaults dropped. */
export function patchAssignmentSearch(
  search: AssignmentSearch,
  patch: Partial<AssignmentSearch>,
): AssignmentSearch {
  return validateAssignmentSearch({ ...search, ...patch });
}

/**
 * Who in a group sits in another coach than most of the group: the coach most
 * of them have (on a tie, the first by name) is the group's own; everyone with
 * another coach is returned. Having no coach counts as a coach of its own.
 */
export function inOtherCoach<T>(
  rows: T[],
  coachOf: (row: T) => { id: string; name: string } | null,
  collator: Intl.Collator,
): Set<T> {
  const NONE = { id: "", name: "Без автобус" };
  const counts = new Map<string, { name: string; count: number }>();
  for (const row of rows) {
    const coach = coachOf(row) ?? NONE;
    const seen = counts.get(coach.id);
    counts.set(coach.id, { name: coach.name, count: (seen?.count ?? 0) + 1 });
  }
  const [own] = [...counts.entries()].toSorted(
    ([, a], [, b]) => b.count - a.count || collator.compare(a.name, b.name),
  );
  return new Set(rows.filter((row) => (coachOf(row) ?? NONE).id !== own?.[0]));
}
