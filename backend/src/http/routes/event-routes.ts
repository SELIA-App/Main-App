import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { createCategoryFn } from "../../app/category/createCategoryFn";
import { copyTypeCategoriesToEventFn } from "../../app/category/copyTypeCategoriesToEventFn";
import { listCategoriesByEventFn } from "../../app/category/listCategoriesByEventFn";
import { listOwnedCategoriesFn } from "../../app/category/listOwnedCategoriesFn";
import { createEventFn } from "../../app/event/createEventFn";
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
  deleteEventBodySchema,
  eventSchema,
  updateEventInputSchema,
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
  validateQuery,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

/** Normal event administration, excluding permanent event deletion. */
const adminScope = "Requires scope `manage:events`.";
const deleteScope = "Requires scope `delete:events`.";

/**
 * Event endpoints.
 * - Public: open-event catalog + an event's categories (via its type).
 * - Admin (`manage:events`): create/update events, list ALL events.
 * - Event deletion (`delete:events`): permanent deletion after a name and
 *   reason confirmation.
 */
export function eventRoutes(dependencies: ServerDependencies) {
  // --- Public catalog ---

  return (
    new Hono<AppEnv>()
      .get(
        "/events",
        describeRoute({
          tags: [Tags.events],
          summary: "List open events",
          description:
            "Public catalog of events currently open for registration.",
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
      )

      .get(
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
      )

      // `?scope=own` returns only the event's own categories (empty = still using
      // type defaults); default resolves to own-or-type-default for the register flow.
      .get(
        "/events/:eventId/categories",
        describeRoute({
          tags: [Tags.events, Tags.categories],
          summary: "List an event's categories",
          description:
            "Public. `?scope=own` returns only the event's own categories; the " +
            "default resolves to own-or-type-default (the register flow).",
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Categories", "categories", z.array(categorySchema)),
          },
        }),
        validateQuery(z.object({ scope: z.enum(["own"]).optional() })),
        async (c) => {
          const eventId = c.req.param("eventId");
          const categories =
            c.req.valid("query").scope === "own"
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
      )

      // --- Admin ---

      .get(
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
        requireScopes("manage:events"),
        async (c) => {
          const events = await listEventsFn({
            eventRepository: dependencies.eventRepository,
          });
          return c.json({ events });
        },
      )

      .post(
        "/events",
        describeRoute({
          tags: [Tags.events],
          summary: "Create an event",
          description:
            "Creates an event and copies hotel/room configuration from the " +
            `most recent configured event of the same type. ${adminScope}`,
          security: bearer,
          responses: {
            201: envelope("Created event", "event", eventSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("manage:events"),
        validateJson(createEventBodySchema, "Invalid event"),
        async (c) => {
          const event = await dependencies.unitOfWork.run((scope) =>
            createEventFn(c.req.valid("json"), scope),
          );
          return c.json({ event }, 201);
        },
      )

      .patch(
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
      )

      .delete(
        "/events/:id",
        describeRoute({
          tags: [Tags.events],
          summary: "Delete an event",
          description:
            "Permanently deletes an event after the caller confirms its exact " +
            `name and supplies a deletion reason. ${deleteScope}`,
          security: bearer,
          parameters: [pathParam("id", "Event id.")],
          responses: {
            204: noContent,
            400: errors[400]("Невалидно потвърждение за изтриване"),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Състезание"),
            409: errors[409]("Състезанието има регистрирани участници"),
          },
        }),
        requireScopes("delete:events"),
        validateJson(
          deleteEventBodySchema,
          "Невалидно потвърждение за изтриване",
        ),
        async (c) => {
          const body = c.req.valid("json");
          const eventId = c.req.param("id");
          const principal = c.get("principal");
          await dependencies.unitOfWork.run(
            (scope) =>
              deleteEventFn(
                { id: eventId, ...body },
                {
                  eventRepository: scope.eventRepository,
                  registrationRepository: scope.registrationRepository,
                },
              ),
            { isolationLevel: "serializable" },
          );
          dependencies.loggerService.info({
            message: "Event deleted",
            eventId,
            eventName: body.confirmationName,
            deletedBy: principal?.subject ?? "unknown",
            reason: body.deletionReason,
          });
          return c.body(null, 204);
        },
      )

      // Create a category owned by this event (per-event customization).
      .post(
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
        requireScopes("manage:events"),
        validateJson(createCategoryBodySchema, "Invalid category"),
        async (c) => {
          const category = await createCategoryFn(
            { eventId: c.req.param("eventId"), ...c.req.valid("json") },
            { categoryRepository: dependencies.categoryRepository },
          );
          return c.json({ category }, 201);
        },
      )

      // Materialize the event's categories from its type's default templates.
      .post(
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
        requireScopes("manage:events"),
        async (c) => {
          // Copies template categories + their grade groups; run atomically so a
          // failure can't leave the event half-customized.
          const categories = await dependencies.unitOfWork.run((scope) =>
            copyTypeCategoriesToEventFn(
              { eventId: c.req.param("eventId") },
              scope,
            ),
          );
          return c.json({ categories }, 201);
        },
      )
  );
}
