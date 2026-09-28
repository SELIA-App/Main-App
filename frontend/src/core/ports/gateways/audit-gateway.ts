import type { AuditLogFilter, AuditLogPage } from "../../entities/audit";

export interface AuditGateway {
  /** `GET /audit-log` — scope `read:audit`. Newest first, cursor-paged by `seq`. */
  list(filter: AuditLogFilter): Promise<AuditLogPage>;
}
