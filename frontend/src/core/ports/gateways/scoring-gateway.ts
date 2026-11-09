import type {
  ScoreInput,
  ScoringBoard,
  ScoringBoardChangesDto,
  ScoringContextDto,
  ScoringOverview,
} from "../../entities";

export interface ScoringGateway {
  /**
   * The jury member's scoring context for one registration. `categoryId` is the
   * category being scored; absent means the main category.
   */
  getContext(registrationId: string, categoryId?: string): Promise<ScoringContextDto>;
  /** Save per-criterion values as a draft. */
  submit(registrationId: string, scores: ScoreInput[]): Promise<void>;
  /** Mark the caller's scoring of this registration complete. */
  finish(registrationId: string, categoryId?: string): Promise<void>;
  /** Correct the caller's own finished values; they stay finished. */
  correctMine(registrationId: string, scores: ScoreInput[]): Promise<void>;
  /** The selected event's window state and the caller's tabs. */
  getOverview(eventId: string): Promise<ScoringOverview>;
  /** Every participant of one category/subcategory with scores. */
  getBoard(
    eventId: string,
    categoryId: string,
    subcategoryId: string | null,
  ): Promise<ScoringBoard>;
  /** `GET /events/:eventId/scoring-board/changes?since=`: only the changed rows. */
  boardChanges(
    eventId: string,
    categoryId: string,
    subcategoryId: string | null,
    since?: string,
  ): Promise<ScoringBoardChangesDto>;
  /** A juror marks a participant's work turned in. */
  markTurnedIn(registrationId: string, categoryId?: string): Promise<void>;
  /** An organizer corrects a juror's existing scores. */
  correctJurorScores(
    registrationId: string,
    jurySubject: string,
    scores: ScoreInput[],
  ): Promise<void>;
}
