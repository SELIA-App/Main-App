import type {
  ScheduleAudience,
  ScheduleEntryView,
  ScheduleOverlapRef,
} from "@/core/entities";

/**
 * Pure helpers for the Schedule page's filters and its team panel: which
 * entries a filter keeps, each Team member's load on a day (Tasks, busy time
 * and the runs of it, Overlaps marked), and who is booked at a given time.
 * An entry with a start and an end takes `[start, end)`; a start alone is a
 * point, which counts as a Task but adds no time.
 */

/** `"09:30"` to 570. */
const minutes = (clock: string) => {
  const [h, m] = clock.split(":");
  return Number(h) * 60 + Number(m);
};

/** 570 to `"09:30"`. */
export const clockOf = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

export interface ScheduleFilter {
  /** Entries for this Audience, and those for everyone. */
  audience?: ScheduleAudience;
  /** Entries this subject is an Owner of. */
  owner?: string;
}

/** The Schedule page's filters as the address carries them. */
export interface ScheduleSearch {
  audience?: ScheduleAudience;
  owner?: string;
}

// `SCHEDULE_AUDIENCES` as plain strings; this file stays free of `@/` value imports.
const AUDIENCES: readonly string[] = [
  "students",
  "teachers",
  "parents",
  "chaperones",
  "jury",
  "staff",
] satisfies readonly ScheduleAudience[];

/** Keeps a known group and a non-empty subject; anything else is dropped. */
export function validateScheduleSearch(search: Record<string, unknown>): ScheduleSearch {
  return {
    audience:
      typeof search.audience === "string" && AUDIENCES.includes(search.audience)
        ? (search.audience as ScheduleAudience)
        : undefined,
    owner: typeof search.owner === "string" && search.owner ? search.owner : undefined,
  };
}

export function entryMatches(entry: ScheduleEntryView, filter: ScheduleFilter): boolean {
  if (
    filter.audience &&
    entry.audiences.length > 0 &&
    !entry.audiences.includes(filter.audience)
  ) {
    return false;
  }
  if (filter.owner && !entry.owners?.some((o) => o.subject === filter.owner)) {
    return false;
  }
  return true;
}

/** A run of busy time; `overlap` when two or more of the entries share it. */
export interface BusySegment {
  start: number;
  end: number;
  entryIds: string[];
  overlap: boolean;
}

export interface MemberLoad {
  subject: string;
  /** Live entries of the day they are an Owner of, hidden and untimed ones included. */
  tasks: number;
  /** Busy minutes; shared time counts once. */
  minutes: number;
  segments: BusySegment[];
  /** They have an Overlap this day. */
  overlap: boolean;
}

const isLive = (entry: ScheduleEntryView) => !entry.withdrawnAt;

/** One Team member's load among the entries of one day. */
export function memberLoad(
  subject: string,
  entries: readonly ScheduleEntryView[],
): MemberLoad {
  const owned = entries.filter(
    (entry) => isLive(entry) && entry.owners?.some((o) => o.subject === subject),
  );
  const spans = owned.flatMap((entry) =>
    entry.startTime && entry.endTime
      ? [{ id: entry.id, start: minutes(entry.startTime), end: minutes(entry.endTime) }]
      : [],
  );
  const bounds = [...new Set(spans.flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);

  const segments: BusySegment[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i]!;
    const end = bounds[i + 1]!;
    const entryIds = spans.filter((s) => s.start < end && s.end > start).map((s) => s.id);
    if (entryIds.length === 0) continue;
    const last = segments.at(-1);
    if (last && last.end === start && last.entryIds.join() === entryIds.join()) {
      last.end = end;
    } else {
      segments.push({ start, end, entryIds, overlap: entryIds.length > 1 });
    }
  }

  return {
    subject,
    tasks: owned.length,
    minutes: segments.reduce((sum, s) => sum + s.end - s.start, 0),
    segments,
    overlap: owned.some((entry) =>
      entry.owners?.some((o) => o.subject === subject && o.overlapsWith.length > 0),
    ),
  };
}

/** The hours the bars span: 08–20 at least, wider when someone works outside. */
export function barRange(loads: readonly MemberLoad[]): { from: number; to: number } {
  let from = 8;
  let to = 20;
  for (const segment of loads.flatMap((l) => l.segments)) {
    from = Math.min(from, Math.floor(segment.start / 60));
    to = Math.max(to, Math.ceil(segment.end / 60));
  }
  return { from, to };
}

export type TeamSort = "tasks" | "time" | "name";

/** Whoever has an Overlap first; then by the chosen order, ties by name. */
export function sortLoads<T extends MemberLoad & { name: string }>(
  rows: readonly T[],
  sort: TeamSort,
): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "bg");
  return [...rows].sort(
    (a, b) =>
      Number(b.overlap) - Number(a.overlap) ||
      (sort === "tasks" ? b.tasks - a.tasks : 0) ||
      (sort === "time" ? b.minutes - a.minutes : 0) ||
      byName(a, b),
  );
}

/**
 * The live entries of the day `subject` is an Owner of that overlap the time
 * `startTime`–`endTime` (the entry being edited, `exceptId`, left out). Empty
 * without a start time.
 */
export function bookedAt(
  subject: string,
  entries: readonly ScheduleEntryView[],
  slot: { startTime: string | null; endTime: string | null; exceptId?: string },
): ScheduleOverlapRef[] {
  if (!slot.startTime) return [];
  const start = minutes(slot.startTime);
  const end = slot.endTime ? minutes(slot.endTime) : start;
  return entries
    .filter((entry) => {
      if (entry.id === slot.exceptId || !isLive(entry) || !entry.startTime) return false;
      if (!entry.owners?.some((o) => o.subject === subject)) return false;
      const otherStart = minutes(entry.startTime);
      const otherEnd = entry.endTime ? minutes(entry.endTime) : otherStart;
      return start < otherEnd && otherStart < end;
    })
    .map(({ id, title, startTime, endTime }) => ({ id, title, startTime, endTime }));
}
