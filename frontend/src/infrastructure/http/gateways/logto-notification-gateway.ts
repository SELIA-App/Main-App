import type { LogtoNotificationGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createLogtoNotificationGateway(
  api: ApiClient,
): LogtoNotificationGateway {
  return {
    async list(filter) {
      // Query params travel as strings; omit unset ones rather than sending "".
      const query: Record<string, string | string[]> = {
        page: String(filter.page),
        size: String(filter.size),
      };
      if (filter.q) query.q = filter.q;
      if (filter.surface) query.surface = filter.surface;
      if (filter.handler?.length) query.handler = filter.handler;
      if (filter.trigger?.length) query.trigger = filter.trigger;
      if (filter.outcome?.length) query.outcome = filter.outcome;
      if (filter.from) query.from = filter.from;
      if (filter.to) query.to = filter.to;
      return await unwrap(api["logto-notifications"].$get({ query }));
    },
  };
}
