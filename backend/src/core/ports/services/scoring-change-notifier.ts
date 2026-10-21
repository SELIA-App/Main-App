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
 * Tells connected scoring clients that a participant's scoring changed, after
 * the write committed. Fire-and-forget: it never fails the request.
 * Implemented by the `/ws/scoring` hub (`realtime/scoring-realtime-hub.ts`).
 */
export interface ScoringChangeNotifier {
  scoringChanged(change: ScoringChange): void;
}
