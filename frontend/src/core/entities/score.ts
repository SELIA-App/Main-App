// ---- Jury scoring ----

export interface ScoringCriterionDto {
  id: string;
  name: string;
  maxPoints: number;
}

export interface MyScoreDto {
  criterionId: string;
  value: number;
  isFinished: boolean;
}

/** A criterion of another phase: read-only for the jury member. */
export interface LockedCriterionDto extends ScoringCriterionDto {
  phaseName: string;
  /** Its phase comes after the current one: not open yet, rather than over. */
  upcoming: boolean;
  value: number | null;
}

/** Everything a jury member needs to score one participant. */
export interface ScoringContextDto {
  criteria: ScoringCriterionDto[];
  lockedCriteria: LockedCriterionDto[];
  pointStep: number;
  maxExaminers: number;
  myScores: MyScoreDto[];
  finishedByMe: boolean;
}

export interface ScoreInput {
  criterionId: string;
  value: number;
}
