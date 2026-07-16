import type { ScoringGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createScoringGateway(api: ApiClient): ScoringGateway {
  return {
    async getContext(registrationId) {
      return await unwrap(
        api.registrations[":registrationId"].scoring.$get({
          param: { registrationId },
        }),
      );
    },
    async submit(registrationId, scores) {
      await unwrap(
        api.registrations[":registrationId"].scores.$post({
          param: { registrationId },
          json: { scores },
        }),
      );
    },
    async finish(registrationId) {
      await unwrap(
        api.registrations[":registrationId"].scores.finish.$post({
          param: { registrationId },
        }),
      );
    },
    async getQueue() {
      return await unwrap(api.me["scoring-queue"].$get());
    },
  };
}
