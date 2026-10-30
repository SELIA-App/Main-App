import type { ScoringBoardParticipant } from "@/core/entities";

export type BoardSort = "code" | "total";
export type SortDirection = "asc" | "desc";

/** URL state of the scoring board: tab, sort and the "mine only" filter. */
export interface ScoringSearch {
  scope?: string;
  sort?: BoardSort;
  dir?: SortDirection;
  mine?: boolean;
}

export function validateScoringSearch(
  search: Record<string, unknown>,
): ScoringSearch {
  return {
    scope: typeof search.scope === "string" ? search.scope : undefined,
    sort:
      search.sort === "code" || search.sort === "total"
        ? search.sort
        : undefined,
    dir: search.dir === "asc" || search.dir === "desc" ? search.dir : undefined,
    mine: search.mine === true || search.mine === "true" ? true : undefined,
  };
}

export const participantLabel = (
  p: Pick<ScoringBoardParticipant, "code" | "firstName">,
) => (p.firstName ? `#${p.code} · ${p.firstName}` : `#${p.code}`);

/** Tints for Duplicates: participants sharing a total (see `tieGroups`). */
export const TIE_COLORS = [
  "bg-amber-100/70 dark:bg-amber-500/15",
  "bg-sky-100/70 dark:bg-sky-500/15",
  "bg-violet-100/70 dark:bg-violet-500/15",
  "bg-rose-100/70 dark:bg-rose-500/15",
  "bg-emerald-100/70 dark:bg-emerald-500/15",
  "bg-orange-100/70 dark:bg-orange-500/15",
  "bg-cyan-100/70 dark:bg-cyan-500/15",
  "bg-fuchsia-100/70 dark:bg-fuchsia-500/15",
  "bg-lime-100/70 dark:bg-lime-500/15",
  "bg-indigo-100/70 dark:bg-indigo-500/15",
];

/** The tie key of a total: compared after rounding to 2 places. */
export const tieKey = (total: number) => total.toFixed(2);

/**
 * Totals shared by two or more participants (only totals > 0, so the
 * unscored are not one big "tie"), mapped to a group index — highest total
 * first — for a stable colour per group.
 */
export function tieGroups(
  participants: Pick<ScoringBoardParticipant, "total">[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of participants) {
    if (p.total <= 0) continue;
    const key = tieKey(p.total);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const groups = new Map<string, number>();
  [...counts.entries()]
    .filter(([, count]) => count > 1)
    .sort(([a], [b]) => Number(b) - Number(a))
    .forEach(([key], index) => groups.set(key, index));
  return groups;
}

/** Search (code or first name), the "mine only" and Duplicates filters, then sort. */
export function visibleBoardRows<
  T extends Pick<
    ScoringBoardParticipant,
    "code" | "firstName" | "total" | "myState" | "capacityReached"
  >,
>(
  participants: T[],
  options: {
    query: string;
    mineOnly: boolean;
    /** Only participants sharing their total with another (see `tieGroups`). */
    duplicatesOnly?: boolean;
    sort: BoardSort;
    direction: SortDirection;
  },
): T[] {
  const q = options.query.trim().toLowerCase();
  const ties = options.duplicatesOnly ? tieGroups(participants) : null;
  const factor = options.direction === "asc" ? 1 : -1;
  return participants
    .filter((p) => {
      if (
        q &&
        !p.code.toLowerCase().includes(q) &&
        !(p.firstName ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (ties && !ties.has(tieKey(p.total))) return false;
      return !options.mineOnly || (p.myState !== "finished" && !p.capacityReached);
    })
    .sort((a, b) => {
      const byCode = a.code.localeCompare(b.code, "bg", { numeric: true });
      if (options.sort === "code") return factor * byCode;
      return factor * (a.total - b.total) || byCode;
    });
}

/** Why a juror can't change scores from another phase. */
export function phaseLockReason(
  phaseName: string | null,
  currentPhaseName: string | null,
): string {
  const from = phaseName ? `от етап „${phaseName}“` : "от друг етап";
  const now = currentPhaseName ? ` Текущият етап е „${currentPhaseName}“.` : "";
  return `Оценките ${from} са заключени.${now} Може да ги коригира само администратор.`;
}
