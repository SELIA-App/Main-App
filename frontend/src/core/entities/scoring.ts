// ---- Scoring module: event overview + category board ----

export type ScoringState = "todo" | "draft" | "finished";

/** Where now falls against the event's run; jurors score only while `active`. */
export type ScoringWindow = "active" | "not_started" | "ended";

export interface ScoringBoardScope {
  categoryId: string;
  categoryName: string;
  subcategoryId: string | null;
  subcategoryName: string | null;
}

export interface ScoringOverview {
  window: ScoringWindow;
  event: {
    id: string;
    name: string;
    shortName: string;
    startsAt: string | null;
    endsAt: string | null;
    currentPhaseName: string | null;
  };
  isAdmin: boolean;
  scopes: ScoringBoardScope[];
}

export interface ScoringBoardJuror {
  subject: string;
  /** Display name from the server; null when it could not be looked up. */
  name: string | null;
  state: ScoringState;
  scores: Record<string, number>;
  total: number | null;
}

export interface ScoringBoardGroupMemberDto {
  registrationId: string;
  code: string;
  name: string | null;
  subcategoryName: string | null;
  /** The member's label in this category; null when none. */
  categoryLabelName: string | null;
  attended: boolean;
  willAttend: boolean;
}

/** A Participant group on the scoring board, with its members. */
export interface ScoringBoardGroupDto {
  id: string;
  name: string;
  members: ScoringBoardGroupMemberDto[];
}

export interface ScoringBoardParticipant {
  registrationId: string;
  code: string;
  name: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  /** The participation's label in this category (a person's row; null on a group row, whose members carry theirs). */
  categoryLabelName: string | null;
  turnedIn: boolean;
  turnedInAt: string | null;
  /** The Registry recorded the arrival. */
  attended: boolean;
  /** False: marked „Няма да дойде“, so nothing can be turned in or scored. */
  willAttend: boolean;
  /** A group category: the row is the group (its first member stands for it). */
  group: ScoringBoardGroupDto | null;
  /** Why a group category's row cannot be turned in or scored. */
  scoringBlocked: "no_group" | "member_not_coming" | null;
  pointStep: number;
  criterionIds: string[];
  myScores: Record<string, number> | null;
  myTotal: number | null;
  myState: ScoringState | null;
  criteriaAverages: Record<string, number> | null;
  juryTotal: number;
  externalTotal: number;
  total: number;
  finishedJurors: number;
  maxExaminers: number;
  capacityReached: boolean;
  jurors: ScoringBoardJuror[] | null;
}

export interface ScoringBoard {
  scope: ScoringBoardScope & { eventId: string };
  /** The category is scored by Participant group: one row per group. */
  isGroup: boolean;
  isAdmin: boolean;
  seesAll: boolean;
  window: ScoringWindow;
  canScore: boolean;
  /** Assigned here while the event runs, but without the juror's role. */
  jurorRoleMissing: boolean;
  criteria: { id: string; name: string; maxPoints: number }[];
  hasAutomatic: boolean;
  topNRestricted: boolean;
  currentPhaseName: string | null;
  /** Criteria of another phase: the viewer, as a juror, can't change them. */
  lockedCriterionIds: string[];
  /** The same with their phase: `upcoming` when it is still to come, else over. */
  lockedCriteria: { id: string; phaseName: string | null; upcoming: boolean }[];
  participants: ScoringBoardParticipant[];
}

/** What happened to a participant's scoring. */
export type ScoringChangeKind = "draft" | "finished" | "turned_in" | "corrected";

/** One change on organizers' „Активност на живо“ feed. */
export interface ScoringActivityDto {
  /** The same change polled twice has the same id. */
  id: number;
  registrationId: string;
  code: string;
  kind: ScoringChangeKind;
  actorSubject: string;
  actorName: string | null;
  jurySubject: string | null;
  juryName: string | null;
  at: string;
}

/**
 * `GET /events/:eventId/scoring-board/changes`: the board's rows changed
 * since the last poll, as the board lists them; `removed` are rows it no
 * longer lists; `activity` only for organizers.
 */
export interface ScoringBoardChangesDto {
  cursor: string;
  changes: ScoringBoardParticipant[];
  removed: string[];
  activity: ScoringActivityDto[];
}

/** A category's participant group (team) with its members' registration ids. */
export interface ParticipantGroupDto {
  id: string;
  eventId: string;
  categoryId: string;
  name: string;
  registrationIds: string[];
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

/** Someone the event's assignments name; `isJuror` false: their role no longer grants the juror's permission. */
export interface AssignedJuror {
  subject: string;
  name: string | null;
  email: string | null;
  username: string | null;
  isJuror: boolean;
}

/** `GET /events/:eventId/jury`. */
export interface EventJuryDto {
  assignments: JuryAssignmentDto[];
  jurors: AssignedJuror[];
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

/** Body of `POST …/scores/import(/preview)`: the picked criteria and the rows as typed. */
export interface ImportAutomaticScoresInput {
  /** At most one per category, never in a group category. */
  criteria: { categoryId: string; criterionName: string }[];
  /** In file order; the first is line 2 of the file. */
  rows: { code: string; points: string }[];
}

/**
 * Body of `POST /events/:eventId/categories/:categoryId/turn-in`: everyone who
 * came, turned in at once. The names are for the history; `count` is what the
 * confirmation showed.
 */
export interface TurnInCategoryInput {
  /** One age group; null: the whole category. */
  subcategoryId: string | null;
  categoryName: string;
  subcategoryName: string | null;
  count: number;
}

export type ImportScoresErrorKind =
  | "duplicateCode"
  | "invalidRow"
  | "tooManyDecimals"
  | "unknownCode"
  | "inSeveralCategories"
  | "inactive"
  | "notComing"
  | "aboveMax";

export type ImportScoresWarningKind = "notInPickedCategories" | "missingFromFile";

/**
 * One problem of an import, per category where it has one. `items` are
 * participant codes, or line numbers for `invalidRow` and `tooManyDecimals`.
 */
export interface ImportScoresIssue<K extends string> {
  kind: K;
  categoryId: string | null;
  categoryName: string | null;
  items: string[];
}

/** The check of an import: errors block it, warnings do not. */
export interface ImportScoresCheck {
  errors: ImportScoresIssue<ImportScoresErrorKind>[];
  warnings: ImportScoresIssue<ImportScoresWarningKind>[];
  categories: {
    categoryId: string;
    categoryName: string;
    criterionName: string;
    toWrite: number;
    overwrites: number;
  }[];
}

export interface ImportAutomaticScoresResult extends ImportScoresCheck {
  written: number;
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

export interface CategoryResultsDto {
  participants: ParticipantResultDto[];
  ranking: ParticipantResultDto[];
  topNRegistrationIds: string[];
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
  /** A group category's Participant groups that turned in; empty otherwise. */
  groups: { id: string; name: string; registrationIds: string[] }[];
}
