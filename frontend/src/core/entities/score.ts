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

/** Everything a jury member needs to score one participant. */
export interface ScoringContextDto {
  criteria: ScoringCriterionDto[];
  pointStep: number;
  maxExaminers: number;
  myScores: MyScoreDto[];
  finishedByMe: boolean;
}

export interface ScoreInput {
  criterionId: string;
  value: number;
}
