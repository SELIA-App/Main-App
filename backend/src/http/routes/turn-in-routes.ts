import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  listTurnInParticipantsFn,
  setRegistrationTurnedInFn,
} from "../../app/registration/turnInFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { registrationSchema, setTurnedInSchema } from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import { turnInParticipantSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

export function turnInRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/turn-ins",
      describeRoute({
        tags: [Tags.turnIn],
        summary: "List participants and their work-submission state",
        description:
          "Minimal active-participant roster for the submission desk. Requires `scoring:turn-in`, `scoring:coordinator` or `scoring:admin`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: envelope(
            "Work-submission roster",
            "participants",
            z.array(turnInParticipantSchema),
          ),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireAnyScope("scoring:turn-in", "scoring:coordinator", "scoring:admin"),
      async (c) => {
        const participants = await listTurnInParticipantsFn(
          c.req.param("eventId"),
          {
            registrationRepository: dependencies.registrationRepository,
            participantDirectory: dependencies.participantDirectory,
          },
        );
        return c.json({ participants });
      },
    )
    .patch(
      "/registrations/:id/turn-in",
      describeRoute({
        tags: [Tags.turnIn],
        summary: "Set a registration's work-submission state",
        description:
          "Sets the submission timestamp to the server time, or clears it. Requires `scoring:turn-in`, `scoring:coordinator` or `scoring:admin`.",
        security: bearer,
        parameters: [pathParam("id", "Registration id.")],
        responses: {
          200: envelope(
            "Updated registration",
            "registration",
            registrationSchema,
          ),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Registration"),
          409: errors[409]("Cancelled registrations cannot be edited"),
        },
      }),
      requireAnyScope("scoring:turn-in", "scoring:coordinator", "scoring:admin"),
      validateJson(setTurnedInSchema, "Невалидна стойност за предадена работа"),
      async (c) => {
        const registration = await setRegistrationTurnedInFn(
          c.req.param("id"),
          c.req.valid("json").turnedIn,
          { registrationRepository: dependencies.registrationRepository },
        );
        if (!registration) {
          return c.json({ message: "Регистрацията не е намерена" }, 404);
        }
        dependencies.scoringRealtime.scoringChanged({
          registrationId: registration.id,
          kind: "turned_in",
          actorSubject: c.get("principal").subject,
        });
        return c.json({ registration });
      },
    );
}
