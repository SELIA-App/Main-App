// ---- Judge scoring queue (dedicated judge view) ----

export type ScoringState = "todo" | "draft" | "finished";

export interface ScoringQueueParticipant {
  registrationId: string;
  code: string;
  categoryId: string | null;
  categoryName: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  state: ScoringState;
  finishedJurors: number;
  maxExaminers: number;
  capacityReached: boolean;
}

export interface ScoringQueueEvent {
  eventId: string;
  eventName: string;
  eventSlug: string;
  currentPhaseId: string | null;
  currentPhaseName: string | null;
  participants: ScoringQueueParticipant[];
}

export interface ScoringQueue {
  events: ScoringQueueEvent[];
}

// ---- Jury assignments + judge directory (admin) ----

export interface Judge {
  subject: string;
  name: string | null;
  email: string | null;
  username: string | null;
}

export interface JuryAssignmentDto {
  id: string;
  eventId: string;
  categoryId: string;
  subcategoryId: string | null;
  phaseId: string | null;
  jurySubject: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateJuryAssignmentInput {
  jurySubject: string;
  categoryId: string;
  subcategoryId: string | null;
  phaseId: string | null;
}

// ---- Scoring config + phases (admin) ----

export interface EventScoringConfigDto {
  id: string;
  eventId: string;
  categoryId: string;
  subcategoryId: string | null;
  pointStep: number;
  maxExaminers: number;
  topN: number | null;
}

export interface UpsertScoringConfigInput {
  categoryId: string;
  subcategoryId?: string | null;
  pointStep?: number;
  maxExaminers?: number;
  topN?: number | null;
}

export interface PhaseDto {
  id: string;
  eventId: string;
  slug: string;
  name: string;
  order: number;
  topNOnly: boolean;
}

export interface CreatePhaseInput {
  slug: string;
  name: string;
  order?: number;
  topNOnly?: boolean;
}

export interface UpdatePhaseInput {
  slug?: string;
  name?: string;
  order?: number;
  topNOnly?: boolean;
}

export interface ImportAutomaticScoresInput {
  categoryId: string;
  criterionName: string;
  rows: { id: string; score: number }[];
}

export interface ImportAutomaticScoresResult {
  written: number;
  unmatchedIds: string[];
}

// ---- Results / ranking (read-only) ----

export type ResultStatus = "official" | "pending";

export interface ParticipantResultDto {
  registrationId: string;
  criteriaAverages: Record<string, number>;
  phaseTotals: Record<string, number>;
  juryTotal: number;
  externalTotal: number;
  total: number;
  eligibleJuryCount: number;
  status: ResultStatus;
  rank: number | null;
}

export interface DuplicateTotalGroupDto {
  total: number;
  registrationIds: string[];
}

export interface CategoryResultsDto {
  participants: ParticipantResultDto[];
  ranking: ParticipantResultDto[];
  topNRegistrationIds: string[];
  duplicateTotalGroups: DuplicateTotalGroupDto[];
}

export interface ResultCriterionDto {
  id: string;
  name: string;
  maxPoints: number;
  phaseId: string | null;
  isAutomatic: boolean;
}

export interface ScopeResultsDto {
  scope: { eventId: string; categoryId: string; subcategoryId: string | null };
  criteria: ResultCriterionDto[];
  results: CategoryResultsDto;
  registrations: { id: string; code: string }[];
}
