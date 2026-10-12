import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
  importAutomaticScoresFn,
  ingestExternalScoresFn,
} from "../../app/scoring/ingestExternalScoresFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { importAutomaticScoresSchema, ingestScoresSchema } from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import {
  importScoresResultSchema,
  ingestResultSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";

/**
 * Inbound automatic/Moodle score ingestion for external services (Git Gate,
 * Moodle). M2M-only via the `write:scores:external` scope. Idempotent; a group
 * target fans out to its member registrations.
 */
export function scoringIngestRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .post(
      "/events/:eventId/scores/ingest",
      describeRoute({
        tags: [Tags.scoringIngest],
        summary: "Ingest external (automatic/Moodle) scores",
        description:
          "M2M-only. Idempotent upsert; a group target fans out to member " +
          "registrations. Requires scope `write:scores:external`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Ingest summary", ingestResultSchema),
          400: errors[400]("Invalid ingest payload"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("write:scores:external"),
      validateJson(ingestScoresSchema, "Невалидни данни за оценки"),
      async (c) => {
        const body = c.req.valid("json");
        // The whole batch (which may fan a group score out to many rows) commits
        // atomically; a validation failure rolls back everything written so far.
        const result = await dependencies.unitOfWork.run((scope) =>
          ingestExternalScoresFn(
            {
              eventId: c.req.param("eventId"),
              systemSubject: c.get("principal").subject,
              source: body.source,
              items: body.scores,
            },
            scope,
          ),
        );
        return c.json(result);
      },
    )
    .post(
      "/events/:eventId/scores/import",
      describeRoute({
        tags: [Tags.scoringIngest],
        summary: "Import automatic scores parsed from CSV",
        description:
          "Admin import by participant code for one automatic criterion. " +
          "Only registrations in this event and criterion category are matched. " +
          "Requires scope `manage:scores`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Import summary", importScoresResultSchema),
          400: errors[400]("Invalid score import"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:scores"),
      validateJson(importAutomaticScoresSchema, "Невалидни данни за импорт"),
      async (c) => {
        const body = c.req.valid("json");
        const result = await dependencies.unitOfWork.run(
          (scope) =>
            importAutomaticScoresFn(
              {
                eventId: c.req.param("eventId"),
                categoryId: body.categoryId,
                criterionName: body.criterionName,
                rows: body.rows,
              },
              scope,
            ),
          { isolationLevel: "serializable" },
        );
        return c.json(result);
      },
    );
}
