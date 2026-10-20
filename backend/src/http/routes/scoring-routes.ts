import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  finishScoresFn,
  getMyScoresFn,
  getScoringContextFn,
  submitScoresFn,
} from "../../app/scoring/juryScoringFns";
import { getMyScoringQueueFn } from "../../app/scoring/scoringQueueFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { scoreSchema, scoreSubmitSchema } from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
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
 * the assignment check lives in the use case. Domain errors thrown by the use
 * cases are mapped to HTTP by the app-wide error handler.
 */
export function scoringRoutes(dependencies: ServerDependencies) {
  const scoringDeps = {
    registrationRepository: dependencies.registrationRepository,
    categoryRepository: dependencies.categoryRepository,
    criterionRepository: dependencies.criterionRepository,
    eventScoringConfigRepository: dependencies.eventScoringConfigRepository,
    juryAssignmentRepository: dependencies.juryAssignmentRepository,
    scoreRepository: dependencies.scoreRepository,
    eventRepository: dependencies.eventRepository,
    phaseRepository: dependencies.phaseRepository,
  };

  const queueDeps = {
    juryAssignmentRepository: dependencies.juryAssignmentRepository,
    registrationRepository: dependencies.registrationRepository,
    scoreRepository: dependencies.scoreRepository,
    eventRepository: dependencies.eventRepository,
    categoryRepository: dependencies.categoryRepository,
    subcategoryRepository: dependencies.subcategoryRepository,
    phaseRepository: dependencies.phaseRepository,
    criterionRepository: dependencies.criterionRepository,
    eventScoringConfigRepository: dependencies.eventScoringConfigRepository,
  };

  // A judge's own queue: every participant they're assigned to score, grouped
  // by event, with their progress. The entry point for the judge-facing view.
  return new Hono<AppEnv>()
    .get(
      "/me/scoring-queue",
      describeRoute({
        tags: [Tags.scoring],
        summary: "The caller's scoring queue",
        description:
          "Every participant the caller is assigned to score, grouped by event, " +
          "with the caller's state and shared examiner completion count. " +
          "Requires scope `manage:scores`.",
        security: bearer,
        responses: {
          200: jsonResponse("Scoring queue", scoringQueueSchema),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:scores"),
      async (c) => {
        const queue = await getMyScoringQueueFn(
          { jurySubject: c.get("principal").subject },
          queueDeps,
        );
        return c.json(queue);
      },
    )

    .get(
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
          409: errors[409](
            "Registration is not scorable or already finished by the caller",
          ),
        },
      }),
      requireScopes("manage:scores"),
      async (c) => {
        const context = await getScoringContextFn(
          {
            registrationId: c.req.param("registrationId"),
            jurySubject: c.get("principal").subject,
          },
          scoringDeps,
        );
        return c.json(context);
      },
    )

    .get(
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
          409: errors[409](
            "Registration is not scorable or already finished by the caller",
          ),
        },
      }),
      requireScopes("manage:scores"),
      async (c) => {
        const scores = await getMyScoresFn(
          {
            registrationId: c.req.param("registrationId"),
            jurySubject: c.get("principal").subject,
          },
          scoringDeps,
        );
        return c.json({ scores });
      },
    )

    .post(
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
          409: errors[409](
            "Registration is not scorable or already finished by the caller",
          ),
        },
      }),
      requireScopes("manage:scores"),
      validateJson(scoreSubmitSchema, "Невалидни оценки"),
      async (c) => {
        // The whole batch is validated then written atomically. A save that
        // changes nothing (a repeated auto-save) is not audited.
        const { scores, changed } = await dependencies.unitOfWork.run((scope) =>
          submitScoresFn(
            {
              registrationId: c.req.param("registrationId"),
              jurySubject: c.get("principal").subject,
              items: c.req.valid("json").scores,
            },
            scope,
          ),
        );
        if (!changed) c.set("auditSkip", true);
        return c.json({ scores });
      },
    )

    .post(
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
      requireScopes("manage:scores"),
      async (c) => {
        // Serializable: the examiner cap is a read-count-then-write invariant, so
        // concurrent finishes for the same scope must not both slip past it.
        const scores = await dependencies.unitOfWork.run(
          (scope) =>
            finishScoresFn(
              {
                registrationId: c.req.param("registrationId"),
                jurySubject: c.get("principal").subject,
              },
              scope,
            ),
          { isolationLevel: "serializable" },
        );
        return c.json({ scores });
      },
    );
}
