import { boardRowLabelNames, matchesLabelFilter } from "./categoryLabels.ts";
import type { ScoringBoard, ScoringBoardParticipant } from "@/core/entities";

/** A board column to sort by; a criterion as `criterion:<id>`. */
export type BoardSort =
  | "code"
  | "name"
  | "subcategory"
  | "label"
  | "mine"
  | "automatic"
  | "jury"
  | "total"
  | `criterion:${string}`;

const SORTS = new Set<string>([
  "code",
  "name",
  "subcategory",
  "label",
  "mine",
  "automatic",
  "jury",
  "total",
]);

export const isBoardSort = (value: unknown): value is BoardSort =>
  typeof value === "string" &&
  (SORTS.has(value) || (value.startsWith("criterion:") && value.length > 10));

/** Points start from the highest; text and code from the start. */
export const defaultSortDirection = (sort: BoardSort): SortDirection =>
  sort === "mine" ||
  sort === "automatic" ||
  sort === "jury" ||
  sort === "total" ||
  sort.startsWith("criterion:")
    ? "desc"
    : "asc";
export type SortDirection = "asc" | "desc";

/** URL state of the scoring board: tab, sort, the "mine only" filter and the expanded view. */
export interface ScoringSearch {
  scope?: string;
  sort?: BoardSort;
  dir?: SortDirection;
  mine?: boolean;
  /** The table takes the whole workspace (the „Разширен изглед“). */
  expanded?: true;
  /** The old column order; without it the board shows the new one. */
  cols?: "classic";
}

/** Column order of the scoring board; „new“ is the default, never in the URL. */
export type BoardColumns = "classic" | "new";

export type BoardColumn =
  | "code"
  | "name"
  | "subcategory"
  | "label"
  | "criteria"
  | "mine"
  | "automatic"
  | "jury"
  | "total"
  | "status"
  | "actions";

const COLUMN_ORDER: Record<BoardColumns, BoardColumn[]> = {
  classic: ["code", "name", "subcategory", "label", "criteria", "mine", "automatic", "jury", "total", "status", "actions"],
  new: ["code", "name", "automatic", "mine", "jury", "total", "status", "actions", "subcategory", "label", "criteria"],
};

/** The board's columns in the chosen order, without those not shown. */
export const boardColumnOrder = (
  columns: BoardColumns,
  shown: (column: BoardColumn) => boolean,
): BoardColumn[] => COLUMN_ORDER[columns].filter(shown);

export function validateScoringSearch(
  search: Record<string, unknown>,
): ScoringSearch {
  return {
    scope: typeof search.scope === "string" ? search.scope : undefined,
    sort: isBoardSort(search.sort) ? search.sort : undefined,
    dir: search.dir === "asc" || search.dir === "desc" ? search.dir : undefined,
    mine: search.mine === true || search.mine === "true" ? true : undefined,
    expanded:
      search.expanded === true || search.expanded === "true" ? true : undefined,
    cols: search.cols === "classic" ? "classic" : undefined,
  };
}

export const participantLabel = (
  p: Pick<ScoringBoardParticipant, "code" | "name"> & {
    group?: { name: string } | null;
  },
) =>
  p.group
    ? `групата „${p.group.name}“`
    : p.name
      ? `${p.code} · ${p.name}`
      : String(p.code);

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

/** „Само непроверените“ or „Само непредалите“ (one at a time). */
export type SubmissionFilter = "unchecked" | "not_turned_in";

/**
 * Checked: as many jurors finished it as the participant needs (`maxExaminers`;
 * with no limit, at least one).
 */
export const isChecked = (
  p: Pick<ScoringBoardParticipant, "finishedJurors" | "maxExaminers">,
) =>
  p.maxExaminers > 0
    ? p.finishedJurors >= p.maxExaminers
    : p.finishedJurors > 0;

/**
 * Search (code or first name), the "mine only" and Duplicates filters, then
 * sort, „Няма да дойде“ last.
 */
export function visibleBoardRows<
  T extends Pick<
    ScoringBoardParticipant,
    | "code"
    | "name"
    | "total"
    | "myState"
    | "capacityReached"
    | "turnedIn"
    | "finishedJurors"
    | "maxExaminers"
    | "willAttend"
    | "group"
    | "scoringBlocked"
    | "categoryLabelName"
    | "subcategoryName"
    | "myScores"
    | "myTotal"
    | "criteriaAverages"
    | "juryTotal"
    | "externalTotal"
  >,
>(
  participants: T[],
  options: {
    query: string;
    mineOnly: boolean;
    /** Only participants the jury has not yet fully scored (see `isChecked`). */
    unscoredOnly?: boolean;
    /** Only participants sharing their total with another (see `tieGroups`). */
    duplicatesOnly?: boolean;
    /** Only who turned in work not yet checked, or only who has not turned it in. */
    submission?: SubmissionFilter;
    /** Only people with this label name (a group when any member has it); see `matchesLabelFilter`. */
    label?: string;
    sort: BoardSort;
    direction: SortDirection;
  },
): T[] {
  const q = options.query.trim().toLowerCase();
  const ties = options.duplicatesOnly ? tieGroups(participants) : null;
  const factor = options.direction === "asc" ? 1 : -1;
  return participants
    .filter((p) => {
      // A group by its name or any member's code or name.
      const searched = [
        p.code,
        p.name ?? "",
        p.group?.name ?? "",
        ...(p.group?.members.flatMap((m) => [m.code, m.name ?? ""]) ?? []),
      ];
      if (q && !searched.some((text) => text.toLowerCase().includes(q))) {
        return false;
      }
      if (ties && !ties.has(tieKey(p.total))) return false;
      if (
        options.label &&
        !boardRowLabelNames(p).some((name) => matchesLabelFilter(name, options.label!))
      ) {
        return false;
      }
      // „Няма да дойде“, or a group category's row nobody can score yet, is no
      // work to do: the work-to-do filters leave it out.
      const notComing = p.willAttend === false || Boolean(p.scoringBlocked);
      if (
        notComing &&
        (options.mineOnly || options.unscoredOnly || options.submission)
      ) {
        return false;
      }
      if (options.unscoredOnly && isChecked(p)) return false;
      if (options.submission === "not_turned_in" && p.turnedIn) return false;
      if (options.submission === "unchecked" && !(p.turnedIn && !isChecked(p))) {
        return false;
      }
      return !options.mineOnly || (p.myState !== "finished" && !p.capacityReached);
    })
    .sort((a, b) => {
      // Without a group first (to be put into one); „Няма да дойде“ last
      // whichever the order, so it does not get in the way.
      const place = (p: T) =>
        p.scoringBlocked === "no_group" ? 0 : p.willAttend === false ? 2 : 1;
      const last = place(a) - place(b);
      if (last !== 0) return last;
      const byCode = a.code.localeCompare(b.code, "bg", { numeric: true });
      if (options.sort === "code") return factor * byCode;
      const av = sortValue(a, options.sort);
      const bv = sortValue(b, options.sort);
      // An empty cell goes last whichever the order.
      if (av === null || bv === null) {
        return (av === null ? 1 : 0) - (bv === null ? 1 : 0) || byCode;
      }
      return factor * compareValues(av, bv) || byCode;
    });
}

type SortValue = string | number;

/**
 * What a row is sorted by in a column; null for an empty cell. The juror's
 * own criterion score, or the jury's average for whoever watches them all.
 */
function sortValue(
  p: Pick<
    ScoringBoardParticipant,
    | "name"
    | "group"
    | "subcategoryName"
    | "categoryLabelName"
    | "myScores"
    | "myTotal"
    | "criteriaAverages"
    | "juryTotal"
    | "externalTotal"
    | "finishedJurors"
    | "total"
  >,
  sort: Exclude<BoardSort, "code">,
): SortValue | null {
  switch (sort) {
    case "name":
      // A group by its name.
      return (p.group ? p.group.name : p.name) || null;
    case "subcategory":
      return p.subcategoryName || null;
    case "label":
      return p.categoryLabelName || null;
    case "mine":
      return p.myTotal ?? null;
    case "automatic":
      return p.externalTotal ?? null;
    case "jury":
      return p.finishedJurors > 0 ? p.juryTotal : null;
    case "total":
      return p.total;
    default: {
      const id = sort.slice("criterion:".length);
      return (p.criteriaAverages ?? p.myScores)?.[id] ?? null;
    }
  }
}

function compareValues(a: SortValue, b: SortValue): number {
  if (typeof a === "string" && typeof b === "string") {
    return a.localeCompare(b, "bg", { numeric: true });
  }
  return (a as number) - (b as number);
}

/** Why a juror can't change scores from another phase. */
export function phaseLockReason(
  phaseName: string | null,
  currentPhaseName: string | null,
  /** The phase is still to come, rather than over. */
  upcoming = false,
): string {
  const now = currentPhaseName ? ` Текущият етап е „${currentPhaseName}“.` : "";
  if (upcoming) {
    const phase = phaseName ? `Етап „${phaseName}“` : "Този етап";
    return `${phase} още не е започнал.${now} Ще можете да оценявате, когато той стане текущ.`;
  }
  const from = phaseName ? `от етап „${phaseName}“` : "от друг етап";
  return `Оценките ${from} са заключени.${now} Може да ги коригира само администратор.`;
}

/**
 * Why a juror has nothing to score now when every criterion of theirs is of
 * another phase: still to come, or over. Null when none is locked.
 */
export function nothingToScoreReason(
  locked: { phaseName: string | null; upcoming: boolean }[],
  currentPhaseName: string | null,
): string | null {
  if (locked.length === 0) return null;
  const upcoming = locked.every((c) => c.upcoming);
  const names = [...new Set(locked.map((c) => c.phaseName).filter(Boolean))];
  const phases =
    names.length === 0
      ? "друг етап"
      : `${names.length === 1 ? "етап" : "етапи"} ${names.map((n) => `„${n}“`).join(", ")}`;
  const now = currentPhaseName ? ` Текущият етап е „${currentPhaseName}“.` : "";
  return upcoming
    ? `Още не може да оценявате: разпределени сте за ${phases}, който още не е започнал.${now} Оценяването ще се отвори, когато той стане текущ.`
    : `Сега не може да оценявате: критериите ви са от ${phases}, който не е текущ.${now} Оценките от минал етап може да коригира само администратор.`;
}

/**
 * The board with the rows a poll brought (`rows`, as the board lists them)
 * put in place, and which of them actually differ from what is shown. A row
 * the board lacks, or a listed one the poll says is gone, needs the whole
 * board reloaded instead (`reload`).
 */
export function mergeBoardChanges(
  board: ScoringBoard,
  rows: readonly ScoringBoardParticipant[],
  removed: readonly string[],
): { reload: true } | { reload: false; board: ScoringBoard; changed: string[] } {
  const byId = new Map(board.participants.map((p) => [p.registrationId, p]));
  if (
    rows.some((row) => !byId.has(row.registrationId)) ||
    removed.some((id) => byId.has(id))
  ) {
    return { reload: true };
  }
  const updated = new Map<string, ScoringBoardParticipant>();
  for (const row of rows) {
    if (JSON.stringify(byId.get(row.registrationId)) !== JSON.stringify(row)) {
      updated.set(row.registrationId, row);
    }
  }
  if (updated.size === 0) return { reload: false, board, changed: [] };
  return {
    reload: false,
    board: {
      ...board,
      participants: board.participants.map(
        (p) => updated.get(p.registrationId) ?? p,
      ),
    },
    changed: [...updated.keys()],
  };
}

/** The feed with the polled changes it lacks, newest first, at most `max`. */
export function mergeActivity<T extends { id: number }>(
  feed: readonly T[],
  polled: readonly T[],
  max: number,
): T[] {
  const known = new Set(feed.map((item) => item.id));
  const fresh = polled.filter((item) => !known.has(item.id));
  if (fresh.length === 0) return feed as T[];
  return [...fresh, ...feed].sort((a, b) => b.id - a.id).slice(0, max);
}

/** Names up to this long stay on one line in a column header. */
const ONE_LINE_HEADER = 16;

/**
 * A column header's name as one line, or two broken at the space that makes
 * the longer line shortest: a long criterion name then takes two short lines
 * instead of one wide column.
 */
export function headerLines(name: string): string[] {
  const text = name.trim().replace(/\s+/g, " ");
  if (text.length <= ONE_LINE_HEADER) return [text];
  let best: [string, string] | null = null;
  for (let i = text.indexOf(" "); i !== -1; i = text.indexOf(" ", i + 1)) {
    const split: [string, string] = [text.slice(0, i), text.slice(i + 1)];
    const longer = Math.max(split[0].length, split[1].length);
    if (!best || longer < Math.max(best[0].length, best[1].length)) best = split;
  }
  return best ?? [text];
}

/** Points on screen: always two decimals, as „7,50“ or „8,00“; „—“ for none. */
export const formatPoints = (value: number | null | undefined) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("bg-BG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

/**
 * Why a typed value cannot be saved, or null when it can (an empty field is
 * not an error: there is just nothing to save yet).
 */
export function pointsError(raw: string, max: number): string | null {
  if (raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return "Въведете число.";
  if (value < 0) return "Точките не могат да са по-малко от 0.";
  if (value > max) return `Най-много ${formatPlain(max)} точки за този критерий.`;
  const tenths = value * 10;
  if (Math.abs(tenths - Math.round(tenths)) > 1e-9) {
    return "Най-много един знак след запетаята, например 7,3.";
  }
  return null;
}

/** A limit in an input hint („Най-много 12 точки“), not a result: no forced decimals. */
const formatPlain = (value: number) =>
  value.toLocaleString("bg-BG", { maximumFractionDigits: 2 });
