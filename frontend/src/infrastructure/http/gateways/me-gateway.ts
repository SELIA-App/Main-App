import type {
  AccountLinkingOptions,
  ParticipantProfileDto,
  Principal,
} from "@/core/entities";
import type { MeGateway } from "@/core/ports";
import { ApiError, type ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createMeGateway(api: ApiClient): MeGateway {
  const routes = apiRoutes.me;
  return {
    async getPrincipal() {
      return (await api.get<{ principal: Principal }>(routes.principal))
        .principal;
    },
    async getProfile() {
      try {
        return (
          await api.get<{ profile: ParticipantProfileDto }>(routes.profile)
        ).profile;
      } catch (error) {
        // No profile resolvable (e.g. directory unavailable) — degrade gracefully.
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async getAccountLinking() {
      return (
        await api.get<{ linking: AccountLinkingOptions }>(routes.accountLinking)
      ).linking;
    },
  };
}
