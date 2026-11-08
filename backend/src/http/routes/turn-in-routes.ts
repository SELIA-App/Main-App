import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { setRegistrationTurnedInFn } from "../../app/registration/turnInFns";
import { listTurnInChangesFn } from "../../app/shared/liveChangesFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  liveChangesQuerySchema,
  registrationResponseSchema,
  setTurnedInSchema,
  toRegistrationResponse,
  turnInChangesSchema,
} from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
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
          "What the turn-in desk polls instead of reloading the participant list: per registration only `active`, `turnedInAt`, `attended` and `willAttend`, for the registrations changed (registration or arrival) since `since` (with a 10 s overlap; every one without `since`). `cursor` is the next `since`. Requires `scoring:turn-in`, `scoring:coordinator` or `scoring:admin`.",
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
          "Sets the submission timestamp to the server time, or clears it. Refused (409) for someone marked „Няма да дойде“ until the mark is undone. In a group category it sets or clears the whole Participant group at once: refused (409) without a group, while a member is marked „Няма да дойде“, and clearing once the group has scores. Requires `scoring:turn-in`, `scoring:coordinator` or `scoring:admin`.",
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
          409: errors[409]("Cancelled, marked „Няма да дойде“, without a group in a group category, or a scored group"),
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
    );
}
