import type { ScheduleEntry, ScheduleMark } from "../../core";

/**
 * The "ново" / "променено" marks (ADR 0004). They come from two per-entry
 * timestamps, not from a diff: `shownAt` (the entry became visible) and
 * `changedAt` (a visible field last changed). Only changes people can see move
 * them, so notes, owners, tasks and edits made while the entry is hidden do not.
 */

/** A mark is shown for this long after `changedAt`. */
export const MARK_WINDOW_MS = 2 * 60 * 60 * 1000;

/** A change this soon after `shownAt` resets both stamps, so the entry stays "ново". */
export const MARK_GRACE_MS = 10 * 60 * 1000;

type Stamped = Pick<
  ScheduleEntry,
  "hidden" | "shownAt" | "changedAt" | "withdrawnAt"
>;

/** The mark to show right now, or null (hidden, withdrawn, or past the window). */
export function markOf(entry: Stamped, now: Date): ScheduleMark | null {
  if (entry.hidden || entry.withdrawnAt || !entry.changedAt) return null;
  if (now.getTime() - entry.changedAt.getTime() >= MARK_WINDOW_MS) return null;
  return entry.shownAt && entry.shownAt.getTime() === entry.changedAt.getTime()
    ? "new"
    : "changed";
}

/** Stamps for an entry that becomes visible now (created visible, or shown). */
export function stampsOnShow(now: Date): {
  shownAt: Date;
  changedAt: Date;
} {
  return { shownAt: now, changedAt: now };
}

/**
 * Stamps for a visible field changing on a currently visible entry: within the
 * grace period both stamps are set again (still "ново"), later only
 * `changedAt` moves (-> "променено").
 */
export function stampsOnVisibleChange(
  entry: Pick<ScheduleEntry, "shownAt">,
  now: Date,
): { shownAt?: Date; changedAt: Date } {
  if (
    !entry.shownAt ||
    now.getTime() - entry.shownAt.getTime() <= MARK_GRACE_MS
  ) {
    return stampsOnShow(now);
  }
  return { changedAt: now };
}
