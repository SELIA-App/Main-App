import type { ScoringResultsGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createScoringResultsGateway(
  api: ApiClient,
): ScoringResultsGateway {
  return {
    async categoryResults(eventId, categoryId) {
      return await unwrap(
        api.events[":eventId"].categories[":categoryId"].results.$get({
          param: { eventId, categoryId },
        }),
      );
    },
    async subcategoryResults(eventId, subcategoryId) {
      return await unwrap(
        api.events[":eventId"].subcategories[":subcategoryId"].results.$get({
          param: { eventId, subcategoryId },
        }),
      );
    },
  };
}
