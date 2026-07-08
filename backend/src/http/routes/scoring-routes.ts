import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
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
import { scoreSchema, scoreSubmitSchema } from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import { scoringContextSchema, scoringQueueSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/** All jury endpoints need `manage:scores` plus an assignment to the scope. */
const juryScope =
  "Requires scope `manage:scores` and a jury assignment covering the participant's scope.";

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
    describeRoute({
      tags: [Tags.scoring],
      summary: "The caller's scoring queue",
      description:
        "Every participant the caller is assigned to score, grouped by event, " +
        "with their progress. Requires scope `manage:scores`.",
      security: bearer,
      responses: {
        200: jsonResponse("Scoring queue", scoringQueueSchema),
        401: errors[401](),
        403: errors[403](),
      },
    }),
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
    describeRoute({
      tags: [Tags.scoring],
      summary: "Scoring context for a participant",
      description: `Criteria, point step, and the caller's current values. ${juryScope}`,
      security: bearer,
      parameters: [pathParam("registrationId", "Registration id.")],
      responses: {
        200: jsonResponse("Scoring context", scoringContextSchema),
        401: errors[401](),
        403: errors[403]("Not assigned to this scope"),
        404: errors[404]("Registration"),
        409: errors[409]("Registration is not scorable"),
      },
    }),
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
        if (status)
          return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );

  app.get(
    "/registrations/:registrationId/my-scores",
    describeRoute({
      tags: [Tags.scoring],
      summary: "The caller's saved scores for a participant",
      description: juryScope,
      security: bearer,
      parameters: [pathParam("registrationId", "Registration id.")],
      responses: {
        200: envelope("Scores", "scores", z.array(scoreSchema)),
        401: errors[401](),
        403: errors[403]("Not assigned to this scope"),
        404: errors[404]("Registration"),
        409: errors[409]("Registration is not scorable"),
      },
    }),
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
        if (status)
          return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );

  app.post(
    "/registrations/:registrationId/scores",
    describeRoute({
      tags: [Tags.scoring],
      summary: "Submit (upsert) scores for a participant",
      description: `A batch of per-criterion values. ${juryScope}`,
      security: bearer,
      parameters: [pathParam("registrationId", "Registration id.")],
      responses: {
        200: envelope("Saved scores", "scores", z.array(scoreSchema)),
        400: errors[400]("Invalid scores"),
        401: errors[401](),
        403: errors[403]("Not assigned to this scope"),
        404: errors[404]("Registration"),
        409: errors[409]("Registration is not scorable"),
      },
    }),
    authenticate,
    requireScopes("manage:scores"),
    validateJson(scoreSubmitSchema, "Invalid scores"),
    async (c) => {
      try {
        const scores = await submitScoresFn(
          {
            registrationId: c.req.param("registrationId"),
            jurySubject: c.get("principal").subject,
            items: c.req.valid("json").scores,
          },
          scoringDeps,
        );
        return c.json({ scores });
      } catch (error) {
        const status = toStatus(error);
        if (status)
          return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );

  app.post(
    "/registrations/:registrationId/scores/finish",
    describeRoute({
      tags: [Tags.scoring],
      summary: "Finish (lock) the caller's scores for a participant",
      description: juryScope,
      security: bearer,
      parameters: [pathParam("registrationId", "Registration id.")],
      responses: {
        200: envelope("Finished scores", "scores", z.array(scoreSchema)),
        401: errors[401](),
        403: errors[403]("Not assigned to this scope"),
        404: errors[404]("Registration"),
        409: errors[409]("Scores cannot be finished yet"),
      },
    }),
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
        if (status)
          return c.json({ message: (error as Error).message }, status);
        throw error;
      }
    },
  );
}
