/**
 * One recorded write request (`GET /audit-log`, scope `read:audit`). Mirrors
 * the backend's `AuditEntry` plus the directory-resolved `actorName`.
 * Timestamps are ISO strings, as JSON delivers them.
 */
export interface AuditEntryDto {
  id: string;
  /** Monotonic insertion order — the paging cursor (see `AuditLogPage`). */
  seq: number;
  eventId: string | null;
  registrationId: string | null;
  actorSubject: string;
  actorKind: "user" | "service";
  /** Logto display name, when the directory lookup resolved one. */
  actorName: string | null;
  method: string;
  /** The route PATTERN, e.g. `/events/:eventId/participants/:registrationId/payment`. */
  route: string;
  params: Record<string, string>;
  /** The request body (the new value), or null for self-service routes. */
  body: unknown;
  status: number;
  createdAt: string;
}

/** One page, newest first. Pass `nextBefore` back as `before` for the next page; null = last page. */
export interface AuditLogPage {
  entries: AuditEntryDto[];
  nextBefore: number | null;
}

export interface AuditLogFilter {
  eventId?: string;
  registrationId?: string;
  actorSubject?: string;
  /** A `seq` cursor — entries strictly older than it. */
  before?: number;
  limit?: number;
}
