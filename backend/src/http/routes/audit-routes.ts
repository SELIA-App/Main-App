import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { assertAuditAccess } from "../../app/audit/auditAccess";
import { listAuditActorsFn } from "../../app/audit/listAuditActorsFn";
import { listAuditLogFn } from "../../app/audit/listAuditLogFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  listAuditActorsQuerySchema,
  listAuditLogQuerySchema,
} from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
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
          "Requires `system:admin`, or `events:admin` with an `eventId` filter. Newest first. Every successful " +
          "authenticated write is recorded (self-service routes without their " +
          "body; staff profile corrections include changed fields). " +
          "Page with `before` = the previous page's `nextBefore`. " +
          "Filter by `action` (`METHOD route`, repeatable — any of them " +
          "matches), by `module` (events, system, accommodation, logistics, " +
          "scoring, self_service — derived from the action), by `noEvent=true` " +
          "(entries that belong to no event: schools, event types, the hotel " +
          "catalog) and by the `from` (inclusive) / `to` (exclusive) instants. " +
          "Each entry carries its `eventName`, its `module` and the " +
          "server-resolved display name of what it changed (`objectName`, and " +
          "one by one in `objects` when it changed several things); a " +
          "write listing several things (jury assignments, jurors added from " +
          "a CSV) also has one readable line per thing (`objectDetails`).",
        security: bearer,
        responses: {
          200: jsonResponse("A page of entries", auditLogPageSchema),
          400: errors[400]("Invalid query parameters"),
          401: errors[401](),
          403: errors[403]("Missing permission, or no `eventId` without `system:admin`"),
        },
      }),
      requireAnyScope("system:admin", "events:admin"),
      validateQuery(listAuditLogQuerySchema, "Невалидни параметри за журнала"),
      async (c) => {
        const query = c.req.valid("query");
        assertAuditAccess(c.get("principal"), query.eventId);
        return c.json(await listAuditLogFn(query, dependencies));
      },
    )
    .get(
      "/audit-log/actors",
      describeRoute({
        tags: [Tags.audit],
        summary: "List everyone who appears in the audit trail",
        description:
          "Requires `system:admin`, or `events:admin` with an `eventId` filter. Distinct actors (optionally of one " +
          "event) with their Logto display names — the options for the " +
          "trail's `actorSubject` filter.",
        security: bearer,
        responses: {
          200: jsonResponse("The actors", auditActorsSchema),
          400: errors[400]("Invalid query parameters"),
          401: errors[401](),
          403: errors[403]("Missing permission, or no `eventId` without `system:admin`"),
        },
      }),
      requireAnyScope("system:admin", "events:admin"),
      validateQuery(
        listAuditActorsQuerySchema,
        "Невалидни параметри за журнала",
      ),
      async (c) => {
        const query = c.req.valid("query");
        assertAuditAccess(c.get("principal"), query.eventId);
        return c.json(await listAuditActorsFn(query, dependencies));
      },
    );
}
