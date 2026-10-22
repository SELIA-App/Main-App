import type {
  AuditActorDto,
  AuditLogFilter,
  AuditLogPage,
} from "../../entities/audit";

export interface AuditGateway {
  /** `GET /audit-log` — `system:admin`, or `events:admin` with `eventId`. Newest first, cursor-paged by `seq`. */
  list(filter: AuditLogFilter): Promise<AuditLogPage>;
  /** `GET /audit-log/actors` — `system:admin`, or `events:admin` with `eventId`. Sorted by name. */
  listActors(eventId: string | undefined): Promise<AuditActorDto[]>;
}
