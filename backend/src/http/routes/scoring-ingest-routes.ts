import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { importAutomaticScoresFn } from "../../app/scoring/importAutomaticScoresFn";
import { ingestExternalScoresFn } from "../../app/scoring/ingestExternalScoresFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  importAutomaticScoresSchema,
  importScoresCheckSchema,
  importScoresResultSchema,
  ingestScoresSchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import { ingestResultSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/**
 * Inbound automatic/Moodle score ingestion for external services (Git Gate,
 * Moodle). M2M-only via the `service:ingest-scores` scope. Idempotent; a group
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
          "registrations. Requires scope `service:ingest-scores`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Ingest summary", ingestResultSchema),
          400: errors[400]("Invalid ingest payload"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("service:ingest-scores"),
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
      "/events/:eventId/scores/import/preview",
      describeRoute({
        tags: [Tags.scoringIngest],
        summary: "Check automatic points parsed from CSV",
        description:
          "Checks a CSV import of automatic points without writing anything: " +
          "the errors that block it, the warnings, and how many points land " +
          "on each picked criterion. Requires `scoring:admin`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Import check", importScoresCheckSchema),
          400: errors[400]("Invalid criteria picked"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("scoring:admin"),
      validateJson(importAutomaticScoresSchema, "Невалидни данни за вмъкване"),
      async (c) => {
        const body = c.req.valid("json");
        const result = await importAutomaticScoresFn(
          {
            eventId: c.req.param("eventId"),
            criteria: body.criteria,
            rows: body.rows,
            write: false,
          },
          dependencies,
        );
        return c.json(result);
      },
    )
    .post(
      "/events/:eventId/scores/import",
      describeRoute({
        tags: [Tags.scoringIngest],
        summary: "Import automatic points parsed from CSV",
        description:
          "Admin import by participant code for the picked automatic " +
          "criteria, at most one per individual category. Each row lands on " +
          "the picked criterion of the one picked category its participant " +
          "takes part in; prior automatic points are replaced. Refused (400) " +
          "while the check (`/scores/import/preview`) has errors. Requires " +
          "`scoring:admin`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Import summary", importScoresResultSchema),
          400: errors[400]("Invalid import, or the file has errors"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("scoring:admin"),
      validateJson(importAutomaticScoresSchema, "Невалидни данни за вмъкване"),
      async (c) => {
        const body = c.req.valid("json");
        const result = await dependencies.unitOfWork.run(
          (scope) =>
            importAutomaticScoresFn(
              {
                eventId: c.req.param("eventId"),
                criteria: body.criteria,
                rows: body.rows,
                write: true,
              },
              scope,
            ),
          { isolationLevel: "serializable" },
        );
        return c.json(result);
      },
    );
}
