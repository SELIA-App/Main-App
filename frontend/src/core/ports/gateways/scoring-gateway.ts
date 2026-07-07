import type {
  ScoreInput,
  ScoringContextDto,
  ScoringQueue,
} from "../../entities";

export interface ScoringGateway {
  /** The jury member's scoring context for one registration. */
  getContext(registrationId: string): Promise<ScoringContextDto>;
  /** Save per-criterion values as a draft. */
  submit(registrationId: string, scores: ScoreInput[]): Promise<void>;
  /** Mark the caller's scoring of this registration complete. */
  finish(registrationId: string): Promise<void>;
  /** The caller's own scoring queue (assigned participants, grouped by event). */
  getQueue(): Promise<ScoringQueue>;
}
