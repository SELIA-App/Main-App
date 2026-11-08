import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  correctMyScoresFn,
  finishScoresFn,
  getMyScoresFn,
  getScoringContextFn,
  submitScoresFn,
} from "../../app/scoring/juryScoringFns";
import {
  correctJurorScoresFn,
  getScoringBoardChangesFn,
  getScoringBoardFn,
  getScoringOverviewFn,
  markTurnedInByJuryFn,
  type ScoringViewer,
} from "../../app/scoring/scoringBoardFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  liveChangesQuerySchema,
  type Principal,
  principalHasScopes,
  registrationResponseSchema,
  toRegistrationResponse,
  scoreSchema,
  scoreSubmitSchema,
} from "../../core";
import { requireAnyScope, requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateJson,
  validateQuery,
} from "../openapi/helpers";
import {
  scoringBoardChangesSchema,
  scoringBoardSchema,
  scoringContextSchema,
  scoringOverviewSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";

const boardQuerySchema = z.object({
  categoryId: z.uuid(),
  subcategoryId: z.uuid().optional(),
});

/** Which participation a jury call is about; absent, the main one (or, for scores written, the criteria's category). */
const participationQuerySchema = z.object({ categoryId: z.uuid().optional() });

const boardChangesQuerySchema = boardQuerySchema.extend(
  liveChangesQuerySchema.shape,
);

/** Jurors, coordinators and scoring admins use the scoring board. */
const boardScope =
  "Requires `scoring:jury`, `scoring:coordinator` or `scoring:admin`.";

const overviewQuerySchema = z.object({ eventId: z.uuid() });

const viewerOf = (principal: Principal): ScoringViewer => ({
  subject: principal.subject,
  isAdmin: principalHasScopes(principal, ["scoring:admin"]),
  // Coordinators watch every category and juror, read-only.
  seesAll:
    principalHasScopes(principal, ["scoring:admin"]) ||
    principalHasScopes(principal, ["scoring:coordinator"]),
  // An assignment without the juror's permission scores nothing.
  isJuror: principalHasScopes(principal, ["scoring:jury"]),
  now: new Date(),
});

/** All jury endpoints need `scoring:jury` plus an assignment to the scope. */
const juryScope =
  "Requires `scoring:jury` and a jury assignment covering the participant's scope.";

/**
 * Jury scoring of a registration (one score per criterion per jury member).
 * `scoring:jury` + being assigned to the participant's scope are both required;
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
    participantLogisticsRepository: dependencies.participantLogisticsRepository,
  };

  const boardDeps = {
    ...scoringDeps,
    subcategoryRepository: dependencies.subcategoryRepository,
    participantDirectory: dependencies.participantDirectory,
    participantGroupRepository: dependencies.participantGroupRepository,
    categoryLabelRepository: dependencies.categoryLabelRepository,
  };

  // The scoring module's entry points: which event it is about, then one
  // category's table at a time.
  return new Hono<AppEnv>()
    .get(
      "/scoring/overview",
      describeRoute({
        tags: [Tags.scoring],
        summary: "The scoring module's tabs for the selected event",
        description:
          "The selected event with its window state (jurors score only while it " +
          "runs, but may open any event they are assigned to), and the scopes the " +
          "caller may open: their assignments, or every scored category for an " +
          `admin or coordinator. ${boardScope}`,
        security: bearer,
        responses: {
          200: jsonResponse("Scoring overview", scoringOverviewSchema),
          400: errors[400]("Invalid query"),
          401: errors[401](),
          403: errors[403]("Not assigned to this event"),
        },
      }),
      requireAnyScope("scoring:jury", "scoring:coordinator", "scoring:admin"),
      validateQuery(overviewQuerySchema, "Невалидни параметри"),
      async (c) => {
        const overview = await getScoringOverviewFn(
          c.req.valid("query"),
          viewerOf(c.get("principal")),
          boardDeps,
        );
        return c.json(overview);
      },
    )

    .get(
      "/events/:eventId/scoring-board",
      describeRoute({
        tags: [Tags.scoring],
        summary: "Every participant of one category/subcategory with scores",
        description:
          "Code, first name, the caller's own scores, jury averages and totals for " +
          "every registered participant in the scope (Top-N qualifiers only in a " +
          "Top-N-only phase). Jurors need an assignment to the scope; they may " +
          "open it any time but `canScore` is true only while the event runs. " +
          "Admins and coordinators (read-only) also get per-criterion averages " +
          `and every juror's scores. ${boardScope}`,
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Scoring board", scoringBoardSchema),
          400: errors[400]("Invalid query"),
          401: errors[401](),
          403: errors[403]("Not assigned to this scope"),
        },
      }),
      requireAnyScope("scoring:jury", "scoring:coordinator", "scoring:admin"),
      validateQuery(boardQuerySchema, "Невалидни параметри"),
      async (c) => {
        const query = c.req.valid("query");
        const board = await getScoringBoardFn(
          {
            eventId: c.req.param("eventId"),
            categoryId: query.categoryId,
            subcategoryId: query.subcategoryId ?? null,
          },
          viewerOf(c.get("principal")),
          boardDeps,
        );
        return c.json(board);
      },
    )

    .get(
      "/events/:eventId/scoring-board/changes",
      describeRoute({
        tags: [Tags.scoring],
        summary: "Scoring board rows changed since the last poll",
        description:
          "What the scoring board polls instead of reloading: the participants of " +
          "the scope whose registration, arrival or scores changed since `since` " +
          "(with a 10 s overlap; every one without `since`), each exactly as the " +
          "board lists it; `removed` are registrations of the scope changed since " +
          "then that the board no longer lists. Admins and coordinators also get " +
          "`activity`: who changed what on the listed participants since `since` " +
          "(kept in the server's memory for a few minutes; empty without `since`). " +
          `\`cursor\` is the next \`since\`. ${boardScope}`,
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Changes", scoringBoardChangesSchema),
          400: errors[400]("Invalid query"),
          401: errors[401](),
          403: errors[403]("Not assigned to this scope"),
        },
      }),
      requireAnyScope("scoring:jury", "scoring:coordinator", "scoring:admin"),
      validateQuery(boardChangesQuerySchema, "Невалидни параметри"),
      async (c) => {
        const query = c.req.valid("query");
        const changes = await getScoringBoardChangesFn(
          {
            eventId: c.req.param("eventId"),
            categoryId: query.categoryId,
            subcategoryId: query.subcategoryId ?? null,
            since: query.since ? new Date(query.since) : undefined,
          },
          viewerOf(c.get("principal")),
          {
            ...boardDeps,
            scoringActivityLog: dependencies.scoringActivityLog,
          },
        );
        return c.json(changes);
      },
    )

    .post(
      "/registrations/:registrationId/scoring/turn-in",
      describeRoute({
        tags: [Tags.scoring],
        summary: "Mark a participant's work turned in (juror)",
        description:
          "Lets a juror record a submission the desk missed, so the participant " +
          "can be scored. Only sets it (clearing stays with `scoring:turn-in`) and " +
          "only while the event runs; in a group category for the whole Participant " +
          `group. ${juryScope}`,
        security: bearer,
        parameters: [pathParam("registrationId", "Registration id.")],
        responses: {
          200: envelope("Updated registration", "registration", registrationResponseSchema),
          401: errors[401](),
          403: errors[403]("Not assigned to this scope"),
          404: errors[404]("Registration"),
          409: errors[409](
            "Registration cancelled, not scorable, marked „Няма да дойде“ (or a group member is) or without a group in a group category, or the event is not running",
          ),
        },
      }),
      requireScopes("scoring:jury"),
      validateQuery(participationQuerySchema, "Невалидни параметри"),
      async (c) => {
        // A group's members are marked together.
        const { registration, changed, memberIds } =
          await dependencies.unitOfWork.run((scope) =>
            markTurnedInByJuryFn(
              {
                registrationId: c.req.param("registrationId"),
                categoryId: c.req.valid("query").categoryId,
              },
              viewerOf(c.get("principal")),
              scope,
            ),
          );
        if (changed) {
          for (const registrationId of memberIds) {
            dependencies.scoringActivityLog.scoringChanged({
              registrationId,
              kind: "turned_in",
              actorSubject: c.get("principal").subject,
            });
          }
        } else {
          c.set("auditSkip", true);
        }
        return c.json({ registration: toRegistrationResponse(registration) });
      },
    )

    .put(
      "/registrations/:registrationId/scores/jurors/:jurySubject",
      describeRoute({
        tags: [Tags.scoring],
        summary: "Correct a juror's scores (organizer)",
        description:
          "Changes values a juror already entered, keeping their draft/finished " +
          "state; an organizer cannot score on a juror's behalf. Not bound to the " +
          "event's run. Requires `scoring:admin`.",
        security: bearer,
        parameters: [
          pathParam("registrationId", "Registration id."),
          pathParam("jurySubject", "The juror's Logto subject."),
        ],
        responses: {
          200: envelope("Juror's scores", "scores", z.array(scoreSchema)),
          400: errors[400]("Invalid scores"),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Registration"),
          409: errors[409]("Registration is not scorable, or marked „Няма да дойде“"),
        },
      }),
      requireScopes("scoring:admin"),
      validateJson(scoreSubmitSchema, "Невалидни оценки"),
      async (c) => {
        const { scores, changed } = await dependencies.unitOfWork.run((scope) =>
          correctJurorScoresFn(
            {
              registrationId: c.req.param("registrationId"),
              jurySubject: c.req.param("jurySubject"),
              items: c.req.valid("json").scores,
            },
            scope,
          ),
        );
        if (changed) {
          dependencies.scoringActivityLog.scoringChanged({
            registrationId: c.req.param("registrationId"),
            kind: "corrected",
            actorSubject: c.get("principal").subject,
            jurySubject: c.req.param("jurySubject"),
          });
        } else {
          c.set("auditSkip", true);
        }
        return c.json({ scores });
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
      requireScopes("scoring:jury"),
      validateQuery(participationQuerySchema, "Невалидни параметри"),
      async (c) => {
        const context = await getScoringContextFn(
          {
            registrationId: c.req.param("registrationId"),
            categoryId: c.req.valid("query").categoryId,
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
      requireScopes("scoring:jury"),
      validateQuery(participationQuerySchema, "Невалидни параметри"),
      async (c) => {
        const scores = await getMyScoresFn(
          {
            registrationId: c.req.param("registrationId"),
            categoryId: c.req.valid("query").categoryId,
            jurySubject: c.get("principal").subject,
          },
          scoringDeps,
        );
        return c.json({ scores });
      },
    )

    .put(
      "/registrations/:registrationId/my-scores",
      describeRoute({
        tags: [Tags.scoring],
        summary: "Correct the caller's finished scores for a participant",
        description:
          "Changes values the caller already entered and finished; they stay " +
          "finished. Only while the event runs and only for criteria of the " +
          `current phase (or of no phase). ${juryScope}`,
        security: bearer,
        parameters: [pathParam("registrationId", "Registration id.")],
        responses: {
          200: envelope("Corrected scores", "scores", z.array(scoreSchema)),
          400: errors[400]("Invalid scores"),
          401: errors[401](),
          403: errors[403]("Not assigned to this scope"),
          404: errors[404]("Registration"),
          409: errors[409](
            "Not finished yet, marked „Няма да дойде“, the criterion's phase is locked, or the event is not running",
          ),
        },
      }),
      requireScopes("scoring:jury"),
      validateJson(scoreSubmitSchema, "Невалидни оценки"),
      async (c) => {
        const subject = c.get("principal").subject;
        const { scores, changed } = await dependencies.unitOfWork.run((scope) =>
          correctMyScoresFn(
            {
              registrationId: c.req.param("registrationId"),
              jurySubject: subject,
              items: c.req.valid("json").scores,
            },
            scope,
          ),
        );
        if (changed) {
          dependencies.scoringActivityLog.scoringChanged({
            registrationId: c.req.param("registrationId"),
            kind: "corrected",
            actorSubject: subject,
            jurySubject: subject,
          });
        } else {
          c.set("auditSkip", true);
        }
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
            "Registration is not scorable or marked „Няма да дойде“, already finished by the caller, or the criterion's phase is locked",
          ),
        },
      }),
      requireScopes("scoring:jury"),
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
        if (changed) {
          const subject = c.get("principal").subject;
          dependencies.scoringActivityLog.scoringChanged({
            registrationId: c.req.param("registrationId"),
            kind: "draft",
            actorSubject: subject,
            jurySubject: subject,
          });
        } else {
          c.set("auditSkip", true);
        }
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
          409: errors[409]("Scores cannot be finished yet, or marked „Няма да дойде“"),
        },
      }),
      requireScopes("scoring:jury"),
      validateQuery(participationQuerySchema, "Невалидни параметри"),
      async (c) => {
        // Serializable: the examiner cap is a read-count-then-write invariant, so
        // concurrent finishes for the same scope must not both slip past it.
        const scores = await dependencies.unitOfWork.run(
          (scope) =>
            finishScoresFn(
              {
                registrationId: c.req.param("registrationId"),
                categoryId: c.req.valid("query").categoryId,
                jurySubject: c.get("principal").subject,
              },
              scope,
            ),
          { isolationLevel: "serializable" },
        );
        const subject = c.get("principal").subject;
        dependencies.scoringActivityLog.scoringChanged({
          registrationId: c.req.param("registrationId"),
          kind: "finished",
          actorSubject: subject,
          jurySubject: subject,
        });
        return c.json({ scores });
      },
    );
}
