import type {
  AuditEntry,
  CreateAuditEntryInput,
} from "../../entities/audit";

/** Append-only: there is deliberately no update or delete. */
export interface AuditLogRepository {
  record(entry: CreateAuditEntryInput): Promise<AuditEntry>;
  list(filter: {
    eventId?: string;
    /** Only entries that belong to no event. */
    noEvent?: boolean;
    registrationId?: string;
    actorSubject?: string;
    /** `METHOD route` keys; an entry matches if it is any of them. */
    actions?: string[];
    /** Inclusive lower bound on `createdAt`. */
    from?: Date;
    /** Exclusive upper bound on `createdAt`. */
    to?: Date;
    /** Only entries with `seq` below this. */
    before?: number;
    limit: number;
  }): Promise<AuditEntry[]>;
  /** Every distinct actor in the trail (optionally of one event). */
  listActors(filter: {
    eventId?: string;
  }): Promise<Pick<AuditEntry, "actorSubject" | "actorKind">[]>;
}
