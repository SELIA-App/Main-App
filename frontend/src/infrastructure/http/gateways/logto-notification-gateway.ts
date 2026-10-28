import type { LogtoNotificationGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createLogtoNotificationGateway(
  api: ApiClient,
): LogtoNotificationGateway {
  return {
    async list(q) {
      return await unwrap(
        api["logto-notifications"].$get({ query: q ? { q } : {} }),
      );
    },
  };
}
