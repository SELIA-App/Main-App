import type {
  CreateJuryAssignmentInput,
  CreatePhaseInput,
  EventScoringConfigDto,
  ImportAutomaticScoresInput,
  ImportAutomaticScoresResult,
  Judge,
  JuryAssignmentDto,
  ParticipantGroupDto,
  PhaseDto,
  UpdatePhaseInput,
  UpsertScoringConfigInput,
} from "../../entities";

/** Scoring configuration admin — `scoring:admin`; participant groups also `scoring:coordinator`. */
export interface ScoringAdminGateway {
  /** Users eligible to be assigned as jury (Logto role grants scoring:jury). */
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
  /** The event's current scoring phase (`null`: no phase). */
  setCurrentPhase(eventId: string, phaseId: string | null): Promise<void>;

  /** Clone another event's phases, criteria and per-scope config into this one. */
  copyFrom(
    eventId: string,
    sourceEventId: string,
  ): Promise<{ phases: number; criteria: number; configs: number }>;

  listGroups(eventId: string, categoryId: string): Promise<ParticipantGroupDto[]>;
  createGroup(
    eventId: string,
    categoryId: string,
    name: string,
  ): Promise<void>;
  deleteGroup(id: string): Promise<void>;
  /** Put a registration in a group, or out of any (`null`). */
  assignGroup(registrationId: string, groupId: string | null): Promise<void>;

  importAutomaticScores(
    eventId: string,
    input: ImportAutomaticScoresInput,
  ): Promise<ImportAutomaticScoresResult>;
}
