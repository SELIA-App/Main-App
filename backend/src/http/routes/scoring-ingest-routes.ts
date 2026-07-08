import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
  ingestExternalScoresFn,
  IngestValidationError,
} from "../../app/scoring/ingestExternalScoresFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { ingestScoresSchema } from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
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
 * Moodle). M2M-only via the `write:scores:external` scope. Idempotent; a group
 * target fans out to its member registrations.
 */
export function registerScoringIngestRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  app.post(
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
    authenticate,
    requireScopes("write:scores:external"),
    validateJson(ingestScoresSchema, "Invalid ingest payload"),
    async (c) => {
      const body = c.req.valid("json");
      try {
        const result = await ingestExternalScoresFn(
          {
            eventId: c.req.param("eventId"),
            systemSubject: c.get("principal").subject,
            source: body.source,
            items: body.scores,
          },
          {
            criterionRepository: dependencies.criterionRepository,
            registrationRepository: dependencies.registrationRepository,
            participantGroupRepository: dependencies.participantGroupRepository,
            scoreRepository: dependencies.scoreRepository,
          },
        );
        return c.json(result);
      } catch (error) {
        if (error instanceof IngestValidationError) {
          return c.json({ message: error.message }, 400);
        }
        throw error;
      }
    },
  );
}
