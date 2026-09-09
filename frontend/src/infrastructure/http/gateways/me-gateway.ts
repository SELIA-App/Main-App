import type { MeGateway } from "@/core/ports";
import { ApiError, type ApiClient, unwrap } from "../apiClient";

export function createMeGateway(api: ApiClient): MeGateway {
  return {
    async getPrincipal() {
      return (await unwrap(api.me.$get())).principal;
    },
    async getProfile() {
      try {
        return (await unwrap(api.me.profile.$get())).profile;
      } catch (error) {
        // No profile resolvable (e.g. directory unavailable) — degrade gracefully.
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async getAccountLinking() {
      return (await unwrap(api.me.account.linking.$get())).linking;
    },
    async patchFields(fields) {
      try {
        await unwrap(api.me.profile.$patch({ json: fields }));
        return true;
      } catch {
        return false;
      }
    }
  };
}
