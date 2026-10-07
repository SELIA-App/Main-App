import type { SystemGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createSystemGateway(api: ApiClient): SystemGateway {
  return {
    async health() {
      return await unwrap(api.health.$get());
    },
  };
}
