import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  addParticipationFn,
  listParticipationsFn,
  offeredCategoriesFn,
  participationViews,
  removeParticipationFn,
} from "../../app/participation/participationFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  addParticipationBodySchema,
  offeredCategorySchema,
  participationViewSchema,
} from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  jsonResponse,
  noContent,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

const access =
  "Requires `scoring:admin`, `scoring:coordinator`, `events:admin`, `accommodation:arrivals` or `accommodation:admin`.";
const allowed = [
  "scoring:admin",
  "scoring:coordinator",
  "events:admin",
  "accommodation:arrivals",
  "accommodation:admin",
] as const;
// Removing deletes the person's scores in that category: not for the Registry.
const removeAccess = "Requires `scoring:admin`, `scoring:coordinator` or `events:admin`.";
const allowedToRemove = ["scoring:admin", "scoring:coordinator", "events:admin"] as const;

/**
 * A person's participations in an event: list, add an additional one, remove
 * an additional one. Changing the main category is the registration edit
 * (`PATCH /registrations/:id`).
 */
export function participationRoutes(dependencies: ServerDependencies) {
  const eventParams = [
    pathParam("eventId", "Event id."),
    pathParam("registrationId", "Registration id."),
  ];
  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/participants/:registrationId/participations",
      describeRoute({
        tags: [Tags.registrations],
        summary: "List a person's participations",
        description: `The main participation first, then the additional ones, with the category and division named, and \`offeredCategories\`: the „само допълнителна“ categories the person meets the conditions of and does not have yet. ${access}`,
        security: bearer,
        parameters: eventParams,
        responses: {
          200: jsonResponse(
            "Participations and the categories that can be added",
            z.object({
              participations: z.array(participationViewSchema),
              offeredCategories: z.array(offeredCategorySchema),
            }),
          ),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Registration"),
        },
      }),
      requireAnyScope(...allowed),
      async (c) => {
        const payload = {
          eventId: c.req.param("eventId"),
          registrationId: c.req.param("registrationId"),
        };
        const [participations, offeredCategories] = await Promise.all([
          listParticipationsFn(payload, dependencies),
          offeredCategoriesFn(payload, dependencies),
        ]);
        return c.json({ participations, offeredCategories });
      },
    )

    .post(
      "/events/:eventId/participants/:registrationId/participations",
      describeRoute({
        tags: [Tags.registrations],
        summary: "Add an additional participation",
        description:
          "Puts the person in one more category. The division is resolved from the student's grade the way the main one is (a category with grade brackets and none fitting is refused); non-students have none. " +
          "Refused (409) for a cancelled registration, a category the person already has (main included), a role the category is not open to, or a category that requires another one the person lacks. " +
          `${access}`,
        security: bearer,
        parameters: eventParams,
        responses: {
          201: envelope(
            "The added participation",
            "participation",
            participationViewSchema,
          ),
          400: errors[400]("Invalid body, or the category is not the event's"),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Registration"),
          409: errors[409](
            "Cancelled registration, category already held, role not allowed, requirement missing, or no fitting grade bracket",
          ),
        },
      }),
      requireAnyScope(...allowed),
      validateJson(addParticipationBodySchema, "Невалидни данни за участие"),
      async (c) => {
        // The checks read what the insert changes.
        const participation = await dependencies.unitOfWork.run(
          (scope) =>
            addParticipationFn(
              {
                eventId: c.req.param("eventId"),
                registrationId: c.req.param("registrationId"),
                categoryId: c.req.valid("json").categoryId,
              },
              scope,
            ),
          { isolationLevel: "serializable" },
        );
        const [view] = await participationViews([participation], dependencies);
        return c.json({ participation: view! }, 201);
      },
    )

    .delete(
      "/events/:eventId/participants/:registrationId/participations/:participationId",
      describeRoute({
        tags: [Tags.registrations],
        summary: "Remove an additional participation",
        description:
          "Removes the participation and the person's scores on that category's criteria in one transaction. " +
          "Refused (409) for the main participation, one already turned in, one that another of the person's participations requires, or a cancelled registration. " +
          `${removeAccess}`,
        security: bearer,
        parameters: [
          ...eventParams,
          pathParam("participationId", "Participation id."),
        ],
        responses: {
          204: noContent,
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Registration or participation"),
          409: errors[409](
            "Main participation, turned in, required by another participation, or cancelled registration",
          ),
        },
      }),
      requireAnyScope(...allowedToRemove),
      async (c) => {
        await dependencies.unitOfWork.run((scope) =>
          removeParticipationFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              participationId: c.req.param("participationId"),
            },
            scope,
          ),
        );
        return c.body(null, 204);
      },
    );
}
