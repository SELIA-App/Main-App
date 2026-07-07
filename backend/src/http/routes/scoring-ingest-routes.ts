import type { Hono } from "hono";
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
    authenticate,
    requireScopes("write:scores:external"),
    async (c) => {
      const parsed = ingestScoresSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json(
          { message: "Invalid ingest payload", issues: parsed.error.issues },
          400,
        );
      }
      try {
        const result = await ingestExternalScoresFn(
          {
            eventId: c.req.param("eventId"),
            systemSubject: c.get("principal").subject,
            source: parsed.data.source,
            items: parsed.data.scores,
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
