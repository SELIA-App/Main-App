import type {
  AuditEntry,
  AuditLogRepository,
  DatabaseService,
  QueryConstraint,
} from "../core";
import { DatabaseTable } from "./config";

export function getAuditLogRepository(
  databaseService: DatabaseService,
): AuditLogRepository {
  return {
    record(entry) {
      return databaseService.create<AuditEntry>(DatabaseTable.AUDIT_LOG, {
        ...entry,
      });
    },
    list({
      eventId,
      noEvent,
      registrationId,
      actorSubject,
      actions,
      from,
      to,
      before,
      limit,
    }) {
      const constraints: QueryConstraint[] = [];
      if (eventId) {
        constraints.push({ field: "eventId", operator: "eq", value: eventId });
      }
      if (noEvent) {
        constraints.push({ field: "eventId", operator: "eq", value: null });
      }
      if (registrationId) {
        constraints.push({
          field: "registrationId",
          operator: "eq",
          value: registrationId,
        });
      }
      if (actorSubject) {
        constraints.push({
          field: "actorSubject",
          operator: "eq",
          value: actorSubject,
        });
      }
      if (from) {
        constraints.push({ field: "createdAt", operator: "gte", value: from });
      }
      if (to) {
        constraints.push({ field: "createdAt", operator: "lt", value: to });
      }
      if (before) {
        constraints.push({ field: "seq", operator: "lt", value: before });
      }
      return databaseService.getAll<AuditEntry>(DatabaseTable.AUDIT_LOG, {
        constraints,
        anyOf: actions?.map(toActionConstraints),
        orderBy: { field: "seq", direction: "desc" },
        pagination: { limit },
      });
    },
    async listActors({ eventId }) {
      const rows = await databaseService.getAll<
        Pick<AuditEntry, "actorSubject" | "actorKind">
      >(DatabaseTable.AUDIT_LOG, {
        constraints: eventId
          ? [{ field: "eventId", operator: "eq", value: eventId }]
          : [],
        columns: ["actorSubject", "actorKind"],
      });
      const bySubject = new Map(rows.map((row) => [row.actorSubject, row]));
      return [...bySubject.values()];
    },
  };
}

/** `"PATCH /registrations/:id"` → method = PATCH AND route = /registrations/:id. */
function toActionConstraints(action: string): QueryConstraint[] {
  const space = action.indexOf(" ");
  return [
    { field: "method", operator: "eq", value: action.slice(0, space) },
    { field: "route", operator: "eq", value: action.slice(space + 1) },
  ];
}
