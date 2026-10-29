import type { ScheduleEntry, ScheduleEntryOwner } from "../../core";

/**
 * Time arithmetic for the Schedule's overlaps and workload. A time of day is a
 * number of minutes since midnight. An entry with a start and an end takes the
 * interval `[start, end)`; an entry with a start only is a point (`end === start`).
 */

export interface Interval {
  start: number;
  end: number;
}

/** `HH:MM` (or `HH:MM:SS` from Postgres) -> minutes since midnight. */
export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours! * 60 + minutes!;
}

/** Minutes since midnight -> `HH:MM`. */
export function toClock(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/**
 * The interval a timed entry takes on its date. Null for an untimed entry (no
 * start), a point for a start without an end.
 */
export function intervalOf(
  startTime: string | null,
  endTime: string | null,
): Interval | null {
  if (!startTime) return null;
  const start = toMinutes(startTime);
  return { start, end: endTime ? toMinutes(endTime) : start };
}

/**
 * Whether two intervals share any time: `a.start < b.end && b.start < a.end`.
 * Back to back is not an overlap, and a point overlaps only the intervals that
 * strictly contain it.
 */
export function intervalsOverlap(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export interface MergedBlock {
  start: number;
  end: number;
  /** The ids of the items in the block, in start order. */
  ids: string[];
}

/**
 * The union of the intervals: overlapping or touching ones become one block,
 * so shared time counts once. Each block lists the ids of the items it holds.
 */
export function mergeIntervals(
  items: readonly { id: string; interval: Interval }[],
): MergedBlock[] {
  const sorted = [...items].sort(
    (a, b) => a.interval.start - b.interval.start || a.interval.end - b.interval.end,
  );
  const blocks: MergedBlock[] = [];
  for (const { id, interval } of sorted) {
    const last = blocks.at(-1);
    if (last && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end);
      last.ids.push(id);
    } else {
      blocks.push({ start: interval.start, end: interval.end, ids: [id] });
    }
  }
  return blocks;
}

/** An entry placed on its date, as far as overlaps are concerned. */
export interface Placed {
  id: string;
  date: string;
  interval: Interval;
}

/** The placement of a live (not withdrawn) timed entry; null otherwise. */
export function placedOf(
  entry: Pick<ScheduleEntry, "id" | "date" | "startTime" | "endTime" | "withdrawnAt">,
): Placed | null {
  if (entry.withdrawnAt) return null;
  const interval = intervalOf(entry.startTime, entry.endTime);
  return interval ? { id: entry.id, date: entry.date, interval } : null;
}

/** The ids of the other placements on the same date that overlap `target`. */
export function overlappingIds(target: Placed, others: readonly Placed[]): string[] {
  return others
    .filter(
      (other) =>
        other.id !== target.id &&
        other.date === target.date &&
        intervalsOverlap(target.interval, other.interval),
    )
    .map((other) => other.id);
}

/** For each Owner subject, the placements of the entries they are an Owner of. */
export function placementsByOwner(
  entries: readonly Pick<
    ScheduleEntry,
    "id" | "date" | "startTime" | "endTime" | "withdrawnAt"
  >[],
  owners: readonly Pick<ScheduleEntryOwner, "entryId" | "ownerSubject">[],
): Map<string, Placed[]> {
  const placed = new Map<string, Placed>();
  for (const entry of entries) {
    const value = placedOf(entry);
    if (value) placed.set(entry.id, value);
  }
  const byOwner = new Map<string, Placed[]>();
  for (const owner of owners) {
    const value = placed.get(owner.entryId);
    if (!value) continue;
    byOwner.set(owner.ownerSubject, [...(byOwner.get(owner.ownerSubject) ?? []), value]);
  }
  return byOwner;
}

/**
 * The ids of the entries `entry` overlaps for `subject` (who must be one of its
 * Owners). Empty for an untimed or withdrawn entry.
 */
export function overlapsFor(
  entry: Pick<ScheduleEntry, "id" | "date" | "startTime" | "endTime" | "withdrawnAt">,
  subject: string,
  placements: ReadonlyMap<string, readonly Placed[]>,
): string[] {
  const own = placedOf(entry);
  if (!own) return [];
  return overlappingIds(own, placements.get(subject) ?? []);
}
