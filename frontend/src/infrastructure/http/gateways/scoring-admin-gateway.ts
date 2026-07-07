import type {
  CreateJuryAssignmentInput,
  CreatePhaseInput,
  EventScoringConfigDto,
  Judge,
  JuryAssignmentDto,
  PhaseDto,
  UpdatePhaseInput,
  UpsertScoringConfigInput,
} from "@/core/entities";
import type { ScoringAdminGateway } from "@/core/ports";
import type { ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createScoringAdminGateway(
  api: ApiClient,
): ScoringAdminGateway {
  const routes = apiRoutes.scoringAdmin;
  return {
    async listJudges() {
      return (await api.get<{ judges: Judge[] }>(routes.judges)).judges;
    },

    async listJury(eventId) {
      return (
        await api.get<{ assignments: JuryAssignmentDto[] }>(routes.jury(eventId))
      ).assignments;
    },
    async assignJury(eventId, input: CreateJuryAssignmentInput) {
      return (
        await api.post<{ assignment: JuryAssignmentDto }>(
          routes.jury(eventId),
          input,
        )
      ).assignment;
    },
    async removeJury(id) {
      await api.del(routes.juryById(id));
    },

    async listConfigs(eventId) {
      return (
        await api.get<{ configs: EventScoringConfigDto[] }>(
          routes.config(eventId),
        )
      ).configs;
    },
    async upsertConfig(eventId, input: UpsertScoringConfigInput) {
      return (
        await api.put<{ config: EventScoringConfigDto }>(
          routes.config(eventId),
          input,
        )
      ).config;
    },

    async listPhases(eventId) {
      return (await api.get<{ phases: PhaseDto[] }>(routes.phases(eventId)))
        .phases;
    },
    async createPhase(eventId, input: CreatePhaseInput) {
      return (
        await api.post<{ phase: PhaseDto }>(routes.phases(eventId), input)
      ).phase;
    },
    async updatePhase(id, input: UpdatePhaseInput) {
      return (await api.patch<{ phase: PhaseDto }>(routes.phaseById(id), input))
        .phase;
    },
    async deletePhase(id) {
      await api.del(routes.phaseById(id));
    },
  };
}
