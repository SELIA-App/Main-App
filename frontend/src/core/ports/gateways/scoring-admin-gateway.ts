import type {
  CreateJuryAssignmentInput,
  CreatePhaseInput,
  EventJuryDto,
  EventScoringConfigDto,
  ImportAutomaticScoresInput,
  ImportAutomaticScoresResult,
  ImportScoresCheck,
  ImportJurorsInput,
  Judge,
  JurorImportPreviewRow,
  JurorImportResult,
  JurorImportRow,
  JuryAssignmentDto,
  NewAccountInput,
  TurnInCategoryInput,
  ParticipantGroupDto,
  PhaseDto,
  CategoryGroupingInput,
  ScoreCriterion,
  SignInCredentials,
  UpdatePhaseInput,
  UpsertScoringConfigInput,
} from "../../entities";

/** Scoring configuration admin — `scoring:admin`; participant groups also `scoring:coordinator`. */
export interface ScoringAdminGateway {
  /** Users eligible to be assigned as jury (Logto role grants scoring:jury). */
  listJudges(): Promise<Judge[]>;
  /** `POST /judges`: a new account with the juror's role. */
  createJudge(input: NewAccountInput): Promise<SignInCredentials>;
  /** `POST /judges/import/preview`: what each CSV row would do; changes nothing. */
  previewJurorImport(rows: JurorImportRow[]): Promise<JurorImportPreviewRow[]>;
  /** `POST /judges/import`: new accounts made, every account given the juror's role. */
  importJurors(input: ImportJurorsInput): Promise<JurorImportResult>;

  /** The event's assignments and everyone they name. */
  listJury(eventId: string): Promise<EventJuryDto>;
  /** One or many assignments in one write; existing ones are not made twice. */
  assignJury(
    eventId: string,
    assignments: CreateJuryAssignmentInput[],
  ): Promise<JuryAssignmentDto[]>;
  removeJury(id: string): Promise<void>;

  listConfigs(eventId: string): Promise<EventScoringConfigDto[]>;
  upsertConfig(
    eventId: string,
    input: UpsertScoringConfigInput,
  ): Promise<EventScoringConfigDto>;

  listPhases(eventId: string): Promise<PhaseDto[]>;
  createPhase(eventId: string, input: CreatePhaseInput): Promise<PhaseDto>;
  updatePhase(id: string, input: UpdatePhaseInput): Promise<PhaseDto>;
  deletePhase(id: string): Promise<void>;
  /** The event's current scoring phase (`null`: no phase). */
  setCurrentPhase(eventId: string, phaseId: string | null): Promise<void>;

  /** Make a category individual or group, with its group size and forming deadline. */
  setCategoryGrouping(
    eventId: string,
    categoryId: string,
    input: CategoryGroupingInput,
  ): Promise<void>;

  /** Replace an event category's criteria (in order); returns the saved list. */
  setCriteria(
    eventId: string,
    categoryId: string,
    criteria: ScoreCriterion[],
  ): Promise<ScoreCriterion[]>;

  /**
   * Copy another event's phases, criteria and per-scope config onto this one,
   * matching categories by slug or name. Refused once this event has scores.
   */
  copyFrom(
    eventId: string,
    sourceEventId: string,
  ): Promise<{
    phases: number;
    criteria: number;
    configs: number;
    /** Source categories this event has no match for. */
    skippedCategories: string[];
    /** Categories whose required category has no counterpart in this event. */
    skippedRequirements: string[];
  }>;

  listGroups(eventId: string, categoryId: string): Promise<ParticipantGroupDto[]>;
  createGroup(
    eventId: string,
    categoryId: string,
    name: string,
  ): Promise<void>;
  deleteGroup(id: string): Promise<void>;
  /** Put a registration in a group, or out of any (`null`). */
  /**
   * With a group the category comes from the group; to clear, `categoryId`
   * says which of the person's groups (absent: the main one).
   */
  assignGroup(registrationId: string, groupId: string | null, categoryId?: string): Promise<void>;

  /** Checks an import of automatic points without writing anything. */
  previewAutomaticScores(
    eventId: string,
    input: ImportAutomaticScoresInput,
  ): Promise<ImportScoresCheck>;
  importAutomaticScores(
    eventId: string,
    input: ImportAutomaticScoresInput,
  ): Promise<ImportAutomaticScoresResult>;

  /** Turns in everyone who came in a category or age group; how many. */
  turnInCategory(
    eventId: string,
    categoryId: string,
    input: TurnInCategoryInput,
  ): Promise<{ turnedIn: number }>;
}
