import type { ScopeResultsDto } from "@/core/entities";
import type { ScoringResultsGateway } from "@/core/ports";
import type { ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createScoringResultsGateway(
  api: ApiClient,
): ScoringResultsGateway {
  const routes = apiRoutes.scoringResults;
  return {
    async categoryResults(eventId, categoryId) {
      return await api.get<ScopeResultsDto>(
        routes.category(eventId, categoryId),
      );
    },
    async subcategoryResults(eventId, subcategoryId) {
      return await api.get<ScopeResultsDto>(
        routes.subcategory(eventId, subcategoryId),
      );
    },
  };
}
