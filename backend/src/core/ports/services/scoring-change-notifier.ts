/** What happened to a participant's scoring, as reported by the REST writes. */
export type ScoringChangeKind = "draft" | "finished" | "turned_in" | "corrected";

export interface ScoringChange {
  registrationId: string;
  kind: ScoringChangeKind;
  /** Who made the change (a juror, the desk, or an organizer). */
  actorSubject: string;
  /** Whose scores changed, when it was scores. */
  jurySubject?: string;
}

/**
 * Records that a participant's scoring changed, after the write committed.
 * Fire-and-forget: it never fails the request.
 */
export interface ScoringChangeNotifier {
  scoringChanged(change: ScoringChange): void;
}

/** One recorded change; `id` grows with every change, so a client can skip repeats. */
export interface ScoringActivityEntry extends ScoringChange {
  id: number;
  at: Date;
}

/**
 * The recent scoring changes, which organizers' scoring board polls for its
 * „Активност на живо“ feed. Process-local and short-lived
 * (`infrastructure/cache/scoring-activity-log.ts`): it only feeds the feed,
 * never the scores.
 */
export interface ScoringActivityLog extends ScoringChangeNotifier {
  /** The changes recorded at or after `from`, oldest first. */
  since(from: Date): ScoringActivityEntry[];
}
