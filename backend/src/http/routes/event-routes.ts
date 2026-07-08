import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { createCategoryFn } from "../../app/category/createCategoryFn";
import {
  AlreadyCustomizedError,
  copyTypeCategoriesToEventFn,
  EventTypeRequiredError,
} from "../../app/category/copyTypeCategoriesToEventFn";
import { listCategoriesByEventFn } from "../../app/category/listCategoriesByEventFn";
import { listOwnedCategoriesFn } from "../../app/category/listOwnedCategoriesFn";
import {
  createEventFn,
  EventTypeNotFoundError,
} from "../../app/event/createEventFn";
import { deleteEventFn } from "../../app/event/deleteEventFn";
import { getEventFn } from "../../app/event/getEventFn";
import { listEventsFn } from "../../app/event/listEventsFn";
import { listOpenEventsFn } from "../../app/event/listOpenEventsFn";
import { updateEventFn } from "../../app/event/updateEventFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  categorySchema,
  createCategoryBodySchema,
  createEventBodySchema,
  eventSchema,
  updateEventInputSchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  queryParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

/** Every write here needs the `manage:events` admin scope. */
const adminScope = "Requires scope `manage:events`.";

/**
 * Event endpoints.
 * - Public: open-event catalog + an event's categories (via its type).
 * - Admin (`manage:events`): create/update/delete events, list ALL events.
 */
export function registerEventRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  // --- Public catalog ---

  app.get(
    "/events",
    describeRoute({
      tags: [Tags.events],
      summary: "List open events",
      description: "Public catalog of events currently open for registration.",
      responses: {
        200: envelope("Open events", "events", z.array(eventSchema)),
      },
    }),
    async (c) => {
      const events = await listOpenEventsFn({
        eventRepository: dependencies.eventRepository,
      });
      return c.json({ events });
    },
  );

  app.get(
    "/events/:id",
    describeRoute({
      tags: [Tags.events],
      summary: "Get an event",
      description: "Public.",
      parameters: [pathParam("id", "Event id.")],
      responses: {
        200: envelope("The event", "event", eventSchema),
        404: errors[404]("Event"),
      },
    }),
    async (c) => {
      const event = await getEventFn(
        { id: c.req.param("id") },
        { eventRepository: dependencies.eventRepository },
      );
      if (!event) {
        return c.json({ message: "Event not found" }, 404);
      }
      return c.json({ event });
    },
  );

  // `?scope=own` returns only the event's own categories (empty = still using
  // type defaults); default resolves to own-or-type-default for the register flow.
  app.get(
    "/events/:eventId/categories",
    describeRoute({
      tags: [Tags.events, Tags.categories],
      summary: "List an event's categories",
      description:
        "Public. `?scope=own` returns only the event's own categories; the " +
        "default resolves to own-or-type-default (the register flow).",
      parameters: [
        pathParam("eventId", "Event id."),
        queryParam("scope", "Set to `own` for only event-owned categories.", {
          type: "string",
          enum: ["own"],
        }),
      ],
      responses: {
        200: envelope("Categories", "categories", z.array(categorySchema)),
      },
    }),
    async (c) => {
      const eventId = c.req.param("eventId");
      const categories =
        c.req.query("scope") === "own"
          ? await listOwnedCategoriesFn(
              { eventId },
              { categoryRepository: dependencies.categoryRepository },
            )
          : await listCategoriesByEventFn(
              { eventId },
              {
                eventRepository: dependencies.eventRepository,
                categoryRepository: dependencies.categoryRepository,
              },
            );
      return c.json({ categories });
    },
  );

  // --- Admin ---

  app.get(
    "/admin/events",
    describeRoute({
      tags: [Tags.events],
      summary: "List all events",
      description: `Admin catalog (every status). ${adminScope}`,
      security: bearer,
      responses: {
        200: envelope("All events", "events", z.array(eventSchema)),
        401: errors[401](),
        403: errors[403](),
      },
    }),
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const events = await listEventsFn({
        eventRepository: dependencies.eventRepository,
      });
      return c.json({ events });
    },
  );

  app.post(
    "/events",
    describeRoute({
      tags: [Tags.events],
      summary: "Create an event",
      description: adminScope,
      security: bearer,
      responses: {
        201: envelope("Created event", "event", eventSchema),
        400: errors[400](),
        401: errors[401](),
        403: errors[403](),
      },
    }),
    authenticate,
    requireScopes("manage:events"),
    validateJson(createEventBodySchema, "Invalid event"),
    async (c) => {
      try {
        const event = await createEventFn(c.req.valid("json"), {
          eventRepository: dependencies.eventRepository,
          eventTypeRepository: dependencies.eventTypeRepository,
        });
        return c.json({ event }, 201);
      } catch (error) {
        if (error instanceof EventTypeNotFoundError) {
          return c.json({ message: error.message }, 400);
        }
        throw error;
      }
    },
  );

  app.patch(
    "/events/:id",
    describeRoute({
      tags: [Tags.events],
      summary: "Update an event",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Event id.")],
      responses: {
        200: envelope("Updated event", "event", eventSchema),
        400: errors[400](),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Event"),
      },
    }),
    authenticate,
    requireScopes("manage:events"),
    validateJson(updateEventInputSchema, "Invalid event"),
    async (c) => {
      const event = await updateEventFn(
        { id: c.req.param("id"), input: c.req.valid("json") },
        { eventRepository: dependencies.eventRepository },
      );
      if (!event) {
        return c.json({ message: "Event not found" }, 404);
      }
      return c.json({ event });
    },
  );

  app.delete(
    "/events/:id",
    describeRoute({
      tags: [Tags.events],
      summary: "Delete an event",
      description: adminScope,
      security: bearer,
      parameters: [pathParam("id", "Event id.")],
      responses: { 204: noContent, 401: errors[401](), 403: errors[403]() },
    }),
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      await deleteEventFn(
        { id: c.req.param("id") },
        { eventRepository: dependencies.eventRepository },
      );
      return c.body(null, 204);
    },
  );

  // Create a category owned by this event (per-event customization).
  app.post(
    "/events/:eventId/categories",
    describeRoute({
      tags: [Tags.events, Tags.categories],
      summary: "Create an event-owned category",
      description: `Per-event customization. ${adminScope}`,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        201: envelope("Created category", "category", categorySchema),
        400: errors[400](),
        401: errors[401](),
        403: errors[403](),
      },
    }),
    authenticate,
    requireScopes("manage:events"),
    validateJson(createCategoryBodySchema, "Invalid category"),
    async (c) => {
      const category = await createCategoryFn(
        { eventId: c.req.param("eventId"), ...c.req.valid("json") },
        { categoryRepository: dependencies.categoryRepository },
      );
      return c.json({ category }, 201);
    },
  );

  // Materialize the event's categories from its type's default templates.
  app.post(
    "/events/:eventId/categories/copy-defaults",
    describeRoute({
      tags: [Tags.events, Tags.categories],
      summary: "Copy category defaults from the event's type",
      description: `Materializes the type's template categories onto the event. ${adminScope}`,
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        201: envelope(
          "Created categories",
          "categories",
          z.array(categorySchema),
        ),
        400: errors[400]("Event has no type"),
        401: errors[401](),
        403: errors[403](),
        409: errors[409]("Event categories are already customized"),
      },
    }),
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      try {
        const categories = await copyTypeCategoriesToEventFn(
          { eventId: c.req.param("eventId") },
          {
            eventRepository: dependencies.eventRepository,
            categoryRepository: dependencies.categoryRepository,
            subcategoryRepository: dependencies.subcategoryRepository,
          },
        );
        return c.json({ categories }, 201);
      } catch (error) {
        if (error instanceof EventTypeRequiredError) {
          return c.json({ message: error.message }, 400);
        }
        if (error instanceof AlreadyCustomizedError) {
          return c.json({ message: error.message }, 409);
        }
        throw error;
      }
    },
  );
}
