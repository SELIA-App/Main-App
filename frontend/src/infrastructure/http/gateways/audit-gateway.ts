import type { AuditGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createAuditGateway(api: ApiClient): AuditGateway {
  return {
    async list(filter) {
      // Query params travel as strings; omit unset ones rather than sending "".
      const query: Record<string, string | string[]> = {};
      if (filter.eventId) query.eventId = filter.eventId;
      if (filter.noEvent) query.noEvent = "true";
      if (filter.module) query.module = filter.module;
      if (filter.registrationId) query.registrationId = filter.registrationId;
      if (filter.actorSubject) query.actorSubject = filter.actorSubject;
      if (filter.actions?.length) query.action = filter.actions;
      if (filter.from) query.from = filter.from;
      if (filter.to) query.to = filter.to;
      if (filter.before !== undefined) query.before = String(filter.before);
      if (filter.limit !== undefined) query.limit = String(filter.limit);
      return await unwrap(api["audit-log"].$get({ query }));
    },
    async listActors(eventId) {
      const { actors } = await unwrap(
        api["audit-log"].actors.$get({ query: eventId ? { eventId } : {} }),
      );
      return actors;
    },
  };
}
