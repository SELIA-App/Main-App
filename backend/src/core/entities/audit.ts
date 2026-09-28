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

/** `GET /audit-log` filters. Newest first; `before` is the paging cursor. */
export const listAuditLogQuerySchema = z.object({
  eventId: z.uuid().optional(),
  registrationId: z.uuid().optional(),
  actorSubject: z.string().min(1).optional(),
  /** A previous page's `nextBefore`; returns entries strictly older than it. */
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type ListAuditLogQuery = z.infer<typeof listAuditLogQuerySchema>;
