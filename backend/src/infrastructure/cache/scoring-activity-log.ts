import type {
  ScoringActivityEntry,
  ScoringActivityLog,
  ScoringChange,
} from "../../core";

/** How long a change stays in the log: far longer than a poll. */
export const SCORING_ACTIVITY_RETENTION_MS = 10 * 60_000;
/** A cap, so a burst of changes cannot grow the log without bound. */
export const SCORING_ACTIVITY_MAX_ENTRIES = 5_000;

/**
 * The recent scoring changes in this process's memory, for organizers'
 * „Активност на живо“ feed. Lost on restart, which only empties the feed.
 */
export function createInMemoryScoringActivityLog(
  now: () => number = Date.now,
): ScoringActivityLog {
  let entries: ScoringActivityEntry[] = [];
  let nextId = 1;

  const prune = () => {
    const cutoff = now() - SCORING_ACTIVITY_RETENTION_MS;
    const first = entries.findIndex((entry) => entry.at.getTime() >= cutoff);
    entries = first === -1 ? [] : entries.slice(first);
    if (entries.length > SCORING_ACTIVITY_MAX_ENTRIES) {
      entries = entries.slice(-SCORING_ACTIVITY_MAX_ENTRIES);
    }
  };

  return {
    scoringChanged(change: ScoringChange) {
      entries.push({ ...change, id: nextId++, at: new Date(now()) });
      prune();
    },
    since(from: Date) {
      prune();
      return entries.filter((entry) => entry.at.getTime() >= from.getTime());
    },
  };
}
