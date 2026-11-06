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
    async correctMine(registrationId, scores) {
      await unwrap(
        api.registrations[":registrationId"]["my-scores"].$put({
          param: { registrationId },
          json: { scores },
        }),
      );
    },
    async getOverview(eventId) {
      return await unwrap(api.scoring.overview.$get({ query: { eventId } }));
    },
    async getBoard(eventId, categoryId, subcategoryId) {
      return await unwrap(
        api.events[":eventId"]["scoring-board"].$get({
          param: { eventId },
          query: subcategoryId ? { categoryId, subcategoryId } : { categoryId },
        }),
      );
    },
    async boardChanges(eventId, categoryId, subcategoryId, since) {
      return await unwrap(
        api.events[":eventId"]["scoring-board"].changes.$get({
          param: { eventId },
          query: {
            categoryId,
            ...(subcategoryId ? { subcategoryId } : {}),
            ...(since ? { since } : {}),
          },
        }),
      );
    },
    async markTurnedIn(registrationId) {
      await unwrap(
        api.registrations[":registrationId"].scoring["turn-in"].$post({
          param: { registrationId },
        }),
      );
    },
    async correctJurorScores(registrationId, jurySubject, scores) {
      await unwrap(
        api.registrations[":registrationId"].scores.jurors[":jurySubject"].$put({
          param: { registrationId, jurySubject },
          json: { scores },
        }),
      );
    },
  };
}
