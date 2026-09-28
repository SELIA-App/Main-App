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
    list({ eventId, registrationId, actorSubject, before, limit }) {
      const constraints: QueryConstraint[] = [];
      if (eventId) {
        constraints.push({ field: "eventId", operator: "eq", value: eventId });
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
      if (before) {
        constraints.push({ field: "seq", operator: "lt", value: before });
      }
      return databaseService.getAll<AuditEntry>(DatabaseTable.AUDIT_LOG, {
        constraints,
        orderBy: { field: "seq", direction: "desc" },
        pagination: { limit },
      });
    },
  };
}
