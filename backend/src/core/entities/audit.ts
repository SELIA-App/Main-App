import { z } from "zod";

/**
 * One successful write request, as recorded by the global audit middleware
 * (see `backend/src/http/middleware/audit-middleware.ts`). Append-only.
 *
 * It is a record of *what was asked* (method, route, params, body) and by whom,
 * not a field-level before/after diff: every write is recorded, so a field's
 * previous value is simply the previous entry for the same target.
 */
export const auditActorKindSchema = z.enum(["user", "service"]);
export type AuditActorKind = z.infer<typeof auditActorKindSchema>;

/**
 * The backoffice area an audited write belongs to (derived from the action,
 * see `app/audit/auditActions.ts`); `self_service` (shown as
 * Участници) is a participant's own registration and profile changes.
 */
export const auditModuleSchema = z.enum([
  "events",
  "system",
  "accommodation",
  "logistics",
  "scoring",
  "schedule",
  "self_service",
]);
export type AuditModule = z.infer<typeof auditModuleSchema>;

export const auditEntrySchema = z.object({
  id: z.string(),
  /** Monotonic insertion order; the paging cursor. */
  seq: z.number().int(),
  eventId: z.string().nullable(),
  registrationId: z.string().nullable(),
  actorSubject: z.string(),
  actorKind: auditActorKindSchema,
  method: z.string(),
  route: z.string(),
  params: z.record(z.string(), z.string()),
  /** Null when the route is self-service (body not retained) or had no body. */
  body: z.unknown().nullable(),
  status: z.number().int(),
  createdAt: z.date(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const createAuditEntryInputSchema = auditEntrySchema.omit({
  id: true,
  seq: true,
  createdAt: true,
});
export type CreateAuditEntryInput = z.infer<typeof createAuditEntryInputSchema>;

/**
 * An action key: the HTTP method and the matched route pattern, e.g.
 * `PATCH /registrations/:id` — the same pair the audit entry records.
 */
export const auditActionSchema = z
  .string()
  .regex(/^(POST|PUT|PATCH|DELETE) \/\S*$/, "Невалидно действие");

/** `GET /audit-log` filters. Newest first; `before` is the paging cursor. */
export const listAuditLogQuerySchema = z.object({
  eventId: z.uuid().optional(),
  /**
   * Only entries that belong to no event (schools, event types, the hotel
   * catalog, accounts). Excludes `eventId`.
   */
  noEvent: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  /** Only entries of this module's actions. */
  module: auditModuleSchema.optional(),
  registrationId: z.uuid().optional(),
  actorSubject: z.string().min(1).optional(),
  /**
   * Only entries whose `METHOD route` is one of these. Repeat the parameter
   * for several (one label can cover more than one route).
   */
  action: z
    .union([auditActionSchema, z.array(auditActionSchema)])
    .transform((value) => (Array.isArray(value) ? value : [value]))
    .optional(),
  /** Only entries recorded at or after this instant (ISO 8601). */
  from: z.iso.datetime({ offset: true }).optional(),
  /** Only entries recorded strictly before this instant (ISO 8601). */
  to: z.iso.datetime({ offset: true }).optional(),
  /** A previous page's `nextBefore`; returns entries strictly older than it. */
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
}).refine((query) => !(query.noEvent && query.eventId), {
  message: "noEvent и eventId не могат да се ползват заедно",
  path: ["noEvent"],
});
export type ListAuditLogQuery = z.infer<typeof listAuditLogQuerySchema>;

/** `GET /audit-log/actors` — who appears in the trail (for the actor filter). */
export const listAuditActorsQuerySchema = z.object({
  eventId: z.uuid().optional(),
});
export type ListAuditActorsQuery = z.infer<typeof listAuditActorsQuerySchema>;
