import type {
  CreateJuryAssignmentInput,
  CreatePhaseInput,
  EventScoringConfigDto,
  ImportAutomaticScoresInput,
  ImportAutomaticScoresResult,
  Judge,
  JuryAssignmentDto,
  PhaseDto,
  UpdatePhaseInput,
  UpsertScoringConfigInput,
} from "../../entities";

/** Scoring configuration admin — all under `manage:events`. */
export interface ScoringAdminGateway {
  /** Users eligible to be assigned as jury (Logto role grants manage:scores). */
  listJudges(): Promise<Judge[]>;

  listJury(eventId: string): Promise<JuryAssignmentDto[]>;
  assignJury(
    eventId: string,
    input: CreateJuryAssignmentInput,
  ): Promise<JuryAssignmentDto>;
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

  importAutomaticScores(
    eventId: string,
    input: ImportAutomaticScoresInput,
  ): Promise<ImportAutomaticScoresResult>;
}
