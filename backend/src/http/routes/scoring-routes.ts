import type { Hono } from "hono";
import {
  createScoreFn,
  RegistrationNotFoundError,
  ScoreConflictError,
} from "../../app/scoring/createScoreFn";
import { getScoreByRegistrationFn } from "../../app/scoring/getScoreByRegistrationFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { scoreFormSchema } from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

/**
 * Scoring endpoints (admin/judge-only). A score is one-per-registration.
 * - `manage:scores` to create a score.
 * - `read:scores` to read a registration's score.
 */
export function registerScoringRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  app.post(
    "/registrations/:registrationId/scores",
    authenticate,
    requireScopes("manage:scores"),
    async (c) => {
      const parsed = scoreFormSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json(
          { message: "Invalid score", issues: parsed.error.issues },
          400,
        );
      }
      try {
        const score = await createScoreFn(
          {
            registrationId: c.req.param("registrationId"),
            form: parsed.data,
          },
          {
            scoreRepository: dependencies.scoreRepository,
            registrationRepository: dependencies.registrationRepository,
          },
        );
        return c.json({ score }, 201);
      } catch (error) {
        if (error instanceof RegistrationNotFoundError) {
          return c.json({ message: error.message }, 404);
        }
        if (error instanceof ScoreConflictError) {
          return c.json({ message: error.message }, 409);
        }
        throw error;
      }
    },
  );

  app.get(
    "/registrations/:registrationId/score",
    authenticate,
    requireScopes("read:scores"),
    async (c) => {
      const score = await getScoreByRegistrationFn(
        { registrationId: c.req.param("registrationId") },
        { scoreRepository: dependencies.scoreRepository },
      );
      if (!score) {
        return c.json({ message: "Score not found" }, 404);
      }
      return c.json({ score });
    },
  );
}
