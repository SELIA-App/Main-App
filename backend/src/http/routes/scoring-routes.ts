import type { Hono } from "hono";
import {
  finishScoresFn,
  getMyScoresFn,
  getScoringContextFn,
  MaxExaminersReachedError,
  RegistrationNotFoundError,
  RegistrationNotScorableError,
  ScoreNotFinishableError,
  ScoreValidationError,
  ScoringAccessError,
  submitScoresFn,
} from "../../app/scoring/juryScoringFns";
import { getMyScoringQueueFn } from "../../app/scoring/scoringQueueFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { scoreSubmitSchema } from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

/**
 * Jury scoring of a registration (one score per criterion per jury member).
 * `manage:scores` + being assigned to the participant's scope are both required;
 * the assignment check lives in the use case.
 */
export function registerScoringRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  const scoringDeps = {
    registrationRepository: dependencies.registrationRepository,
    categoryRepository: dependencies.categoryRepository,
    criterionRepository: dependencies.criterionRepository,
    eventScoringConfigRepository: dependencies.eventScoringConfigRepository,
    juryAssignmentRepository: dependencies.juryAssignmentRepository,
    scoreRepository: dependencies.scoreRepository,
  };

  const queueDeps = {
    juryAssignmentRepository: dependencies.juryAssignmentRepository,
    registrationRepository: dependencies.registrationRepository,
    scoreRepository: dependencies.scoreRepository,
    eventRepository: dependencies.eventRepository,
    categoryRepository: dependencies.categoryRepository,
    subcategoryRepository: dependencies.subcategoryRepository,
  };

  // Map domain errors to HTTP. Rethrow unknown errors for the global handler.
  const toStatus = (error: unknown): 400 | 403 | 404 | 409 | null => {
    if (error instanceof RegistrationNotFoundError) return 404;
    if (error instanceof ScoringAccessError) return 403;
    if (error instanceof ScoreValidationError) return 400;
    if (
      error instanceof RegistrationNotScorableError ||
      error instanceof ScoreNotFinishableError ||
      error instanceof MaxExaminersReachedError
    ) {
      return 409;
    }
    return null;
  };

  // A judge's own queue: every participant they're assigned to score, grouped
  // by event, with their progress. The entry point for the judge-facing view.
  app.get(
    "/me/scoring-queue",
    authenticate,
    requireScopes("manage:scores"),
    async (c) => {
      const queue = await getMyScoringQueueFn(
        { jurySubject: c.get("principal").subject },
        queueDeps,
      );
      return c.json(queue);
    },
  );

  app.get(
    "/registrations/:registrationId/scoring",
    authenticate,
    requireScopes("manage:scores"),
    async (c) => {
      try {
        const context = await getScoringContextFn(
          {
            registrationId: c.req.param("registrationId"),
            jurySubject: c.get("principal").subject,
          },
          scoringDeps,
        );
        return c.json(context);
      } catch (error) {
        const status = toStatus(error);
        if (status) return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );

  app.get(
    "/registrations/:registrationId/my-scores",
    authenticate,
    requireScopes("manage:scores"),
    async (c) => {
      try {
        const scores = await getMyScoresFn(
          {
            registrationId: c.req.param("registrationId"),
            jurySubject: c.get("principal").subject,
          },
          scoringDeps,
        );
        return c.json({ scores });
      } catch (error) {
        const status = toStatus(error);
        if (status) return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );

  app.post(
    "/registrations/:registrationId/scores",
    authenticate,
    requireScopes("manage:scores"),
    async (c) => {
      const parsed = scoreSubmitSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json(
          { message: "Invalid scores", issues: parsed.error.issues },
          400,
        );
      }
      try {
        const scores = await submitScoresFn(
          {
            registrationId: c.req.param("registrationId"),
            jurySubject: c.get("principal").subject,
            items: parsed.data.scores,
          },
          scoringDeps,
        );
        return c.json({ scores });
      } catch (error) {
        const status = toStatus(error);
        if (status) return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );

  app.post(
    "/registrations/:registrationId/scores/finish",
    authenticate,
    requireScopes("manage:scores"),
    async (c) => {
      try {
        const scores = await finishScoresFn(
          {
            registrationId: c.req.param("registrationId"),
            jurySubject: c.get("principal").subject,
          },
          scoringDeps,
        );
        return c.json({ scores });
      } catch (error) {
        const status = toStatus(error);
        if (status) return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );
}
