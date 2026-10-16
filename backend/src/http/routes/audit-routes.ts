import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { listAuditActorsFn } from "../../app/audit/listAuditActorsFn";
import { listAuditLogFn } from "../../app/audit/listAuditLogFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  listAuditActorsQuerySchema,
  listAuditLogQuerySchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  errors,
  jsonResponse,
  Tags,
  validateQuery,
} from "../openapi/helpers";
import { auditActorsSchema, auditLogPageSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/** Read side of the audit trail written by `audit-middleware.ts`. */
export function auditRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/audit-log",
      describeRoute({
        tags: [Tags.audit],
        summary: "Browse the audit trail of write requests",
        description:
          "Requires scope `read:audit`. Newest first. Every successful " +
          "authenticated write is recorded (self-service routes without their " +
          "body; staff profile corrections include changed fields). " +
          "Page with `before` = the previous page's `nextBefore`. " +
          "Filter by `action` (`METHOD route`, repeatable — any of them " +
          "matches) and by the `from` (inclusive) / `to` (exclusive) instants.",
        security: bearer,
        responses: {
          200: jsonResponse("A page of entries", auditLogPageSchema),
          400: errors[400]("Invalid query parameters"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("read:audit"),
      validateQuery(listAuditLogQuerySchema, "Невалидни параметри за журнала"),
      async (c) =>
        c.json(await listAuditLogFn(c.req.valid("query"), dependencies)),
    )
    .get(
      "/audit-log/actors",
      describeRoute({
        tags: [Tags.audit],
        summary: "List everyone who appears in the audit trail",
        description:
          "Requires scope `read:audit`. Distinct actors (optionally of one " +
          "event) with their Logto display names — the options for the " +
          "trail's `actorSubject` filter.",
        security: bearer,
        responses: {
          200: jsonResponse("The actors", auditActorsSchema),
          400: errors[400]("Invalid query parameters"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("read:audit"),
      validateQuery(
        listAuditActorsQuerySchema,
        "Невалидни параметри за журнала",
      ),
      async (c) =>
        c.json(await listAuditActorsFn(c.req.valid("query"), dependencies)),
    );
}
