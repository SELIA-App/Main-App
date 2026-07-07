import type {
  EventParticipant,
  RegistrationDto,
  RegistrationForm,
} from "@/core/entities";
import type { RegistrationGateway } from "@/core/ports";
import { ApiError, type ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createRegistrationGateway(api: ApiClient): RegistrationGateway {
  const routes = apiRoutes.registrations;
  return {
    async register(eventId, form: RegistrationForm) {
      return (
        await api.post<{ registration: RegistrationDto }>(
          routes.forEvent(eventId),
          form,
        )
      ).registration;
    },
    async listParticipants(eventId) {
      return (
        await api.get<{ participants: EventParticipant[] }>(
          routes.participants(eventId),
        )
      ).participants;
    },
    async getMine(eventId) {
      try {
        return (
          await api.get<{ registration: RegistrationDto }>(routes.mine(eventId))
        ).registration;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async updateMine(eventId, input) {
      return (
        await api.patch<{ registration: RegistrationDto }>(
          routes.mine(eventId),
          input,
        )
      ).registration;
    },
    async cancelMine(eventId) {
      await api.del(routes.mine(eventId));
    },
    async adminUpdate(id, input) {
      return (
        await api.patch<{ registration: RegistrationDto }>(
          routes.byId(id),
          input,
        )
      ).registration;
    },
  };
}
