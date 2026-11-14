/**
 * One recorded write request (`GET /audit-log`, `system:admin` | `events:admin`). Mirrors
 * the backend's `AuditEntry` plus the directory-resolved `actorName`.
 * Timestamps are ISO strings, as JSON delivers them.
 */
/** The backoffice area an entry's write belongs to (derived by the server from the action). */
export type AuditModule =
  | "events"
  | "system"
  | "accommodation"
  | "logistics"
  | "scoring"
  | "schedule"
  | "self_service";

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
  /** Name of the entry's event; null when it belongs to no event. */
  eventName: string | null;
  /** Null for a route that is no longer audited. */
  module: AuditModule | null;
  /**
   * Server-resolved display name of whatever the entry changed (a
   * participant's code and name, a school, a hotel, a room, ...); null when it
   * had no single object or the row has since been deleted.
   */
  objectName: string | null;
  /**
   * The same names one by one — several when the write changed several
   * things at once; empty when `objectName` is null.
   */
  objects: string[];
  /**
   * One line per thing the write listed (each jury assignment, each juror
   * added from a CSV); null for other writes.
   */
  objectDetails: string[] | null;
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
  /** Only entries that belong to no event (schools, event types, the hotel catalog, accounts). */
  noEvent?: boolean;
  module?: AuditModule;
  registrationId?: string;
  actorSubject?: string;
  /** `METHOD route` keys (e.g. `PATCH /registrations/:id`); any of them matches. */
  actions?: string[];
  /** Inclusive lower bound on the entry time (ISO). */
  from?: string;
  /** Exclusive upper bound on the entry time (ISO). */
  to?: string;
  /** A `seq` cursor — entries strictly older than it. */
  before?: number;
  limit?: number;
}

/** Someone who appears in the trail (`GET /audit-log/actors`) — the actor filter's options. */
export interface AuditActorDto {
  subject: string;
  kind: "user" | "service";
  /** Logto display name; null for services or when the lookup failed. */
  name: string | null;
}
