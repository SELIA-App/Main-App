import type {
  AuditEntry,
  CreateAuditEntryInput,
} from "../../entities/audit";

/** Append-only: there is deliberately no update or delete. */
export interface AuditLogRepository {
  record(entry: CreateAuditEntryInput): Promise<AuditEntry>;
  list(filter: {
    eventId?: string;
    registrationId?: string;
    actorSubject?: string;
    /** Only entries with `seq` below this. */
    before?: number;
    limit: number;
  }): Promise<AuditEntry[]>;
}
