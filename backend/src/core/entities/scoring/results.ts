/**
 * Value types for the scoring engine (`computeCategoryResults`). These are
 * plain in-memory shapes — the app layer loads them from the repositories and
 * feeds them to the pure engine, so the engine has no I/O and is fully testable.
 */

export type ScoreSource = "jury" | "automatic" | "moodle";

/** One score row: a jury member's (or external system's) value for a criterion. */
export interface EngineScore {
  registrationId: string;
  criterionId: string;
  /** Logto subject of the jury member, or the system subject for external scores. */
  jurySubject: string;
  value: number;
  isFinished: boolean;
  source: ScoreSource;
}

/** The minimal criterion shape the engine needs. */
export interface EngineCriterion {
  id: string;
  phaseId: string | null;
  isAutomatic: boolean;
}

export interface ComputeResultsInput {
  /** All registrations in the scored scope (event + category[/subcategory]). */
  registrationIds: string[];
  criteria: EngineCriterion[];
  scores: EngineScore[];
  /** Jury who must finish for a result to be official (from EventScoringConfig). */
  maxExaminers: number;
  /** Advancement cutoff; null = no top-N. */
  topN?: number | null;
  /** Optional frozen pool allowed into the ranking. */
  rankingRegistrationIds?: string[];
  /** Optional frozen Top-N membership; bypasses cutoff recalculation. */
  fixedTopNRegistrationIds?: string[];
}

export type ResultStatus = "official" | "pending";

export interface ParticipantResult {
  registrationId: string;
  /** Average per jury criterion (criterionId -> average over eligible jury). */
  criteriaAverages: Record<string, number>;
  /** Jury total split by phase (phaseId, or "none" for null-phase criteria). */
  phaseTotals: Record<string, number>;
  juryTotal: number;
  externalTotal: number;
  total: number;
  eligibleJuryCount: number;
  status: ResultStatus;
  /** Dense rank among official participants; null while pending. */
  rank: number | null;
}

export interface DuplicateTotalGroup {
  total: number;
  registrationIds: string[];
}

export interface CategoryResults {
  /** Every participant in scope (official + pending). */
  participants: ParticipantResult[];
  /** Official participants only, sorted by total desc with dense ranks. */
  ranking: ParticipantResult[];
  /** Official participants at or above the top-N cutoff (tie-inclusive). */
  topNRegistrationIds: string[];
  /** Groups of official participants sharing the same (rounded) positive total. */
  duplicateTotalGroups: DuplicateTotalGroup[];
}
