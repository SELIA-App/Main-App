import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  createTransportOptionGroupFn,
  deleteTransportOptionGroupFn,
  listTransportOptionGroupsFn,
  updateTransportOptionGroupFn,
} from "../../app/accommodation/transportOptionFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createTransportOptionGroupBodySchema,
  transportOptionGroupSchema,
  updateTransportOptionGroupSchema,
} from "../../core";
import { requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

const adminScope = "Requires scope `manage:events`.";

/**
 * Per-event transport option groups — the admin-configured questions (stops,
 * departure times, directions …) asked of participants who pick an organised
 * route. Reading requires an authenticated principal (used in register flow);
 * writing is event administration (`manage:events`).
 */
export function transportOptionRoutes(dependencies: ServerDependencies) {
  const deps = {
    transportOptionGroupRepository: dependencies.transportOptionGroupRepository,
  };

  return new Hono<AppEnv>()
    .get(
      "/events/:eventId/transport-options",
      describeRoute({
        tags: [Tags.events],
        summary: "List an event's transport option groups",
        description:
          "Transport options for an event. Ordered by route, then the admin's `sortOrder`.",
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          200: envelope(
            "Transport option groups",
            "transportOptions",
            z.array(transportOptionGroupSchema),
          ),
          401: errors[401](),
        },
      }),
      async (c) =>
        c.json({
          transportOptions: await listTransportOptionGroupsFn(
            { eventId: c.req.param("eventId") },
            deps,
          ),
        }),
    )

    .post(
      "/events/:eventId/transport-options",
      describeRoute({
        tags: [Tags.events],
        summary: "Add a transport option group to an event",
        description: adminScope,
        security: bearer,
        parameters: [pathParam("eventId", "Event id.")],
        responses: {
          201: envelope(
            "Created group",
            "transportOption",
            transportOptionGroupSchema,
          ),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
        },
      }),
      requireScopes("manage:events"),
      validateJson(
        createTransportOptionGroupBodySchema,
        "Невалидни данни за група с опции за транспорт",
      ),
      async (c) => {
        const transportOption = await createTransportOptionGroupFn(
          { eventId: c.req.param("eventId"), input: c.req.valid("json") },
          deps,
        );
        return c.json({ transportOption }, 201);
      },
    )

    .patch(
      "/events/:eventId/transport-options/:groupId",
      describeRoute({
        tags: [Tags.events],
        summary: "Update a transport option group",
        description: adminScope,
        security: bearer,
        parameters: [
          pathParam("eventId", "Event id."),
          pathParam("groupId", "Transport option group id."),
        ],
        responses: {
          200: envelope(
            "Updated group",
            "transportOption",
            transportOptionGroupSchema,
          ),
          400: errors[400](),
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Transport option group"),
        },
      }),
      requireScopes("manage:events"),
      validateJson(updateTransportOptionGroupSchema, "Невалидни данни за промяна"),
      async (c) => {
        const transportOption = await updateTransportOptionGroupFn(
          {
            eventId: c.req.param("eventId"),
            groupId: c.req.param("groupId"),
            input: c.req.valid("json"),
          },
          deps,
        );
        return c.json({ transportOption });
      },
    )

    .delete(
      "/events/:eventId/transport-options/:groupId",
      describeRoute({
        tags: [Tags.events],
        summary: "Delete a transport option group",
        description:
          `${adminScope} Existing registrations keep their stored answer; ` +
          "only the question disappears from the form.",
        security: bearer,
        parameters: [
          pathParam("eventId", "Event id."),
          pathParam("groupId", "Transport option group id."),
        ],
        responses: {
          204: noContent,
          401: errors[401](),
          403: errors[403](),
          404: errors[404]("Transport option group"),
        },
      }),
      requireScopes("manage:events"),
      async (c) => {
        await deleteTransportOptionGroupFn(
          {
            eventId: c.req.param("eventId"),
            groupId: c.req.param("groupId"),
          },
          deps,
        );
        return c.body(null, 204);
      },
    );
}
