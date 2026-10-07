import type {
  AuditActorDto,
  AuditLogFilter,
  AuditLogPage,
} from "../../entities/audit";

export interface AuditGateway {
  /** `GET /audit-log` — scope `read:audit`. Newest first, cursor-paged by `seq`. */
  list(filter: AuditLogFilter): Promise<AuditLogPage>;
  /** `GET /audit-log/actors` — scope `read:audit`. Sorted by name. */
  listActors(eventId: string | undefined): Promise<AuditActorDto[]>;
}
