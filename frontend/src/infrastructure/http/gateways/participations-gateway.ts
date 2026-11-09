import type { ParticipationsGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createParticipationsGateway(api: ApiClient): ParticipationsGateway {
  const at = (eventId: string, registrationId: string) => ({
    eventId,
    registrationId,
  });
  return {
    async list(eventId, registrationId) {
      return unwrap(
        api.events[":eventId"].participants[":registrationId"].participations.$get({
          param: at(eventId, registrationId),
        }),
      );
    },
    async changes(eventId, since) {
      return unwrap(
        api.events[":eventId"]["additional-categories"].changes.$get({
          param: { eventId },
          query: since ? { since } : {},
        }),
      );
    },
    async add(eventId, registrationId, categoryId) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"].participations.$post({
            param: at(eventId, registrationId),
            json: { categoryId },
          }),
        )
      ).participation;
    },
    async remove(eventId, registrationId, participationId) {
      await unwrap(
        api.events[":eventId"].participants[":registrationId"].participations[
          ":participationId"
        ].$delete({
          param: { ...at(eventId, registrationId), participationId },
        }),
      );
    },
  };
}
