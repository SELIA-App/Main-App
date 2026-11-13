import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { turnInCategoryFn } from "../../app/registration/turnInCategoryFn";
import { setRegistrationTurnedInFn } from "../../app/registration/turnInFns";
import { listTurnInChangesFn } from "../../app/shared/liveChangesFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  liveChangesQuerySchema,
  registrationResponseSchema,
  setTurnedInSchema,
  toRegistrationResponse,
  turnInCategoryResultSchema,
  turnInCategorySchema,
  turnInChangesSchema,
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
import type { AppEnv } from "../types";

export function turnInRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/turn-ins/changes",
      describeRoute({
        tags: [Tags.scoring],
        summary: "Work submission changes since the last poll",
        description:
          "What the turn-in desk polls instead of reloading the participant list: per registration only `active`, `turnedInAt` (the main participation), `participations` (every participation with its category, division, Participant group and own `turnedInAt`), `attended` and `willAttend`, for the registrations changed (registration or arrival) since `since` (with a 10 s overlap; every one without `since`). `cursor` is the next `since`. Requires `scoring:turn-in`, `scoring:coordinator` or `scoring:admin`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: jsonResponse("Changes", turnInChangesSchema),
          400: errors[400]("Invalid query"),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireAnyScope("scoring:turn-in", "scoring:coordinator", "scoring:admin"),
      validateQuery(liveChangesQuerySchema, "Невалидни параметри"),
      async (c) => {
        const { since } = c.req.valid("query");
        return c.json(
          await listTurnInChangesFn(
            {
              eventId: c.req.param("eventId"),
              since: since ? new Date(since) : undefined,
              now: new Date(),
            },
            dependencies,
          ),
        );
      },
    )
    .patch(
      "/registrations/:id/turn-in",
      describeRoute({
        tags: [Tags.turnIn],
        summary: "Set a registration's work-submission state",
        description:
          "Sets the submission timestamp to the server time, or clears it, on the participation in `categoryId` (absent: the main one; 409 if the person does not take part in it). Each category is turned in on its own: it never touches the same person's other participations. Refused (409) for someone marked „Няма да дойде“ until the mark is undone. In a group category it sets or clears the whole Participant group at once: refused (409) without a group, while a member is marked „Няма да дойде“, and clearing once the group has scores. Requires `scoring:turn-in`, `scoring:coordinator` or `scoring:admin`.",
        security: bearer,
        parameters: [pathParam("id", "Registration id.")],
        responses: {
          200: envelope(
            "Updated registration",
            "registration",
            registrationResponseSchema,
          ),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Registration"),
          409: errors[409]("Cancelled, marked „Няма да дойде“, without a group in a group category, a scored group, or a category the person does not take part in"),
        },
      }),
      requireAnyScope("scoring:turn-in", "scoring:coordinator", "scoring:admin"),
      validateJson(setTurnedInSchema, "Невалидна стойност за предадена работа"),
      async (c) => {
        // A group's members are written together.
        const result = await dependencies.unitOfWork.run((scope) =>
          setRegistrationTurnedInFn(
            c.req.param("id"),
            c.req.valid("json").turnedIn,
            scope,
            c.get("principal").subject,
            c.req.valid("json").categoryId,
          ),
        );
        if (!result) {
          return c.json({ message: "Регистрацията не е намерена" }, 404);
        }
        for (const registrationId of result.memberIds) {
          dependencies.scoringActivityLog.scoringChanged({
            registrationId,
            kind: "turned_in",
            actorSubject: c.get("principal").subject,
          });
        }
        return c.json({
          registration: toRegistrationResponse(result.registration),
        });
      },
    )
    .post(
      "/events/:eventId/categories/:categoryId/turn-in",
      describeRoute({
        tags: [Tags.turnIn],
        summary: "Turn in everyone who came in a category or age group",
        description:
          "Turns in, in one step, every active registration with a participation in the category (main or additional), in `subcategoryId` when given, whom the Registry has marked as arrived and who is not marked „Няма да дойде“. In a group category it turns in each Participant group whose members all came and skips anyone without a group; there `subcategoryId` must be null (409). All or nothing: refused (409) if anything in the category or age group is turned in already, if no one is left to turn in, or if the number differs from `count` (what the confirmation showed). `categoryName` and `subcategoryName` are for the history, which keeps the body. Requires `scoring:admin`.",
        security: bearer,
        parameters: [
          pathParam("eventId", "Event id."),
          pathParam("categoryId", "Category id."),
        ],
        responses: {
          200: jsonResponse("How many were turned in", turnInCategoryResultSchema),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Category or age group"),
          409: errors[409]("Something turned in already, no one who came, a changed count, or an age group of a group category"),
        },
      }),
      requireScopes("scoring:admin"),
      validateJson(turnInCategorySchema, "Невалидни данни за отбелязване"),
      async (c) => {
        const body = c.req.valid("json");
        const actorSubject = c.get("principal").subject;
        // „Nothing turned in yet“ is checked and written in one go.
        const result = await dependencies.unitOfWork.run(
          (scope) =>
            turnInCategoryFn(
              {
                eventId: c.req.param("eventId"),
                categoryId: c.req.param("categoryId"),
                subcategoryId: body.subcategoryId,
                count: body.count,
                actorSubject,
              },
              scope,
            ),
          { isolationLevel: "serializable" },
        );
        for (const registrationId of result.registrationIds) {
          dependencies.scoringActivityLog.scoringChanged({
            registrationId,
            kind: "turned_in",
            actorSubject,
          });
        }
        return c.json({ turnedIn: result.turnedIn });
      },
    );
}
