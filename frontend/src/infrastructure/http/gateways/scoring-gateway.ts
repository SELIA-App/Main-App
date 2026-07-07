import type { ScoreInput, ScoringContextDto } from "@/core/entities";
import type { ScoringGateway } from "@/core/ports";
import type { ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createScoringGateway(api: ApiClient): ScoringGateway {
  const routes = apiRoutes.scoring;
  return {
    async getContext(registrationId) {
      return await api.get<ScoringContextDto>(routes.context(registrationId));
    },
    async submit(registrationId, scores: ScoreInput[]) {
      await api.post(routes.scores(registrationId), { scores });
    },
    async finish(registrationId) {
      await api.post(routes.finishScores(registrationId), {});
    },
  };
}
