import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { createCategoryFn } from "../../app/category/createCategoryFn";
import { listCategoriesByEventFn } from "../../app/category/listCategoriesByEventFn";
import { createEventFn } from "../../app/event/createEventFn";
import { deleteEventFn } from "../../app/event/deleteEventFn";
import { getEventFn } from "../../app/event/getEventFn";
import { listEventsFn } from "../../app/event/listEventsFn";
import { listOpenEventsFn } from "../../app/event/listOpenEventsFn";
import { updateEventFn } from "../../app/event/updateEventFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  categoryWithCriteriaSchema,
  createCategoryBodySchema,
  createEventBodySchema,
  deleteEventBodySchema,
  eventSchema,
  principalHasScopes,
  STAFF_PERMISSIONS,
  updateEventInputSchema,
} from "../../core";
import { requireAnyScope, requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  Tags,
  validateJson,
  validateParam,
  validateQuery,
} from "../openapi/helpers";
import type { AppEnv } from "../types";

/** Normal event administration, excluding permanent event deletion. */
const adminScope = "Requires `events:admin`.";

/** Permanent event deletion requires the distinct high-privilege scope. */
const deleteScope = "Requires `events:delete`.";

/**
 * Event catalog and lifecycle routes.
 *
 * Authenticated:
 *   - GET  /events                        List open events
 *   - GET  /events/:id                    Get one event by id or slug (non-staff: open only)
 *   - GET  /events/:eventId/categories    List categories for an event
 *
 * Staff event picker (any backoffice permission):
 *   - GET   /admin/events                 List all events (every status); jury-only callers: assigned events
 *
 * Admin (events:admin):
 *   - POST  /events                       Create event (+ seed categories/subcategories/hotels/rooms)
 *   - PATCH /events/:id                   Update event
 *   - POST  /events/:eventId/categories   Create event-owned category
 *
 * Admin (events:delete):
 *   - DELETE /events/:id                  Permanent deletion (requires confirmation)
 */
export function eventRoutes(dependencies: ServerDependencies) {
  return (
    new Hono<AppEnv>()
      // --- Authenticated ---

      .get(
        "/events",
        describeRoute({
          tags: [Tags.events],
          summary: "List open events",
          description: "Catalog of events currently open for registration.",
          security: bearer,
          responses: {
            200: envelope("Open events", "events", z.array(eventSchema)),
            401: errors[401](),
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
          description:
            "Get one event by its UUID or its slug (a slug is never UUID-shaped). " +
            "Staff (any backoffice permission) get it whatever its status; anyone " +
            "else only an `open` event — any other status is a 404, as for an " +
            "unknown event. The participant portal's `/me/<slug>` pages resolve " +
            "their event here.",
          security: bearer,
          parameters: [pathParam("id", "Event UUID or slug.")],
          responses: {
            200: envelope("The event", "event", eventSchema),
            400: errors[400]("Invalid route parameters"),
            401: errors[401](),
            404: errors[404]("Event"),
          },
        }),
        validateParam(z.object({ id: z.string().min(1) })),
        async (c) => {
          const { id } = c.req.valid("param");
          const event = await getEventFn(
            { idOrSlug: id, principal: c.get("principal") },
            { eventRepository: dependencies.eventRepository },
          );
          if (!event) {
            return c.json({ message: "Състезанието не е намерено" }, 404);
          }
          return c.json({ event });
        },
      )

      .get(
        "/events/:eventId/categories",
        describeRoute({
          tags: [Tags.events, Tags.categories],
          summary: "List an event's categories",
          description: "List categories for an event.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Categories", "categories", z.array(categoryWithCriteriaSchema)),
            400: errors[400]("Invalid route parameters"),
            401: errors[401](),
          },
        }),
        validateParam(z.object({ eventId: z.string().uuid() })),
        validateQuery(z.object({ scope: z.enum(["own"]).optional() })),
        async (c) => {
          const { eventId } = c.req.valid("param");
          const categories = await listCategoriesByEventFn(
            { eventId },
            dependencies,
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
          description:
            "Staff catalog (every status), the shared event picker. Requires any " +
            "backoffice permission. A caller whose only staff permission is " +
            "`scoring:jury` gets just the events with a jury assignment for them.",
          security: bearer,
          responses: {
            200: envelope("All events", "events", z.array(eventSchema)),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireAnyScope(...STAFF_PERMISSIONS),
        async (c) => {
          const events = await listEventsFn(
            {
              eventRepository: dependencies.eventRepository,
              juryAssignmentRepository: dependencies.juryAssignmentRepository,
            },
            c.get("principal"),
          );
          return c.json({ events });
        },
      )

      .post(
        "/events",
        describeRoute({
          tags: [Tags.events],
          summary: "Create an event",
          description:
            "Creates an event and copies categories and subcategories from the " +
            "selected event type. Optionally clones hotel inventory (hotels, " +
            "capacities, rooms) from `copyHotelsFromEventId` and the scoring " +
            "setup from `copyScoringFromEventId` — independent choices, in the " +
            "same transaction. Copying hotels additionally requires " +
            `\`accommodation:admin\`. ${adminScope}`,
          security: bearer,
          responses: {
            201: envelope("Created event", "event", eventSchema),
            400: errors[400](
              "Invalid body, unknown event type, or unknown event to copy from",
            ),
            401: errors[401](),
            409: errors[409]("Slug already used by another event"),
            403: errors[403](),
          },
        }),
        requireScopes("events:admin"),
        validateJson(createEventBodySchema, "Невалидни данни за състезание"),
        async (c) => {
          const body = c.req.valid("json");
          // Hotel inventory is accommodation-admin territory: an events admin
          // without that scope may create the event but not seed its hotels.
          if (
            body.copyHotelsFromEventId &&
            !principalHasScopes(c.get("principal"), ["accommodation:admin"])
          ) {
            return c.json({ message: "Нямате права за това действие" }, 403);
          }
          const event = await dependencies.unitOfWork.run((scope) =>
            createEventFn(body, scope),
          );
          return c.json({ event }, 201);
        },
      )

      .patch(
        "/events/:id",
        describeRoute({
          tags: [Tags.events],
          summary: "Update an event",
          description: `Updates event details. The slug changes only when sent (renaming keeps it). Event type cannot be changed after creation. ${adminScope}`,
          security: bearer,
          parameters: [pathParam("id", "Event id.")],
          responses: {
            200: envelope("Updated event", "event", eventSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Event"),
            409: errors[409]("Slug already used by another event"),
          },
        }),
        requireScopes("events:admin"),
        validateParam(z.object({ id: z.string().uuid() })),
        validateJson(updateEventInputSchema, "Невалидни данни за състезание"),
        async (c) => {
          const { id } = c.req.valid("param");
          const event = await updateEventFn(
            { id, input: c.req.valid("json") },
            { eventRepository: dependencies.eventRepository },
          );
          if (!event) {
            return c.json({ message: "Състезанието не е намерено" }, 404);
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
        requireScopes("events:delete"),
        validateParam(z.object({ id: z.string().uuid() })),
        validateJson(
          deleteEventBodySchema,
          "Невалидно потвърждение за изтриване",
        ),
        async (c) => {
          const body = c.req.valid("json");
          const { id: eventId } = c.req.valid("param");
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
            201: envelope("Created category", "category", categoryWithCriteriaSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("events:admin"),
        validateParam(z.object({ eventId: z.string().uuid() })),
        validateJson(createCategoryBodySchema, "Невалидни данни за категория"),
        async (c) => {
          const { eventId } = c.req.valid("param");
          const category = await dependencies.unitOfWork.run((scope) =>
            createCategoryFn({ eventId, ...c.req.valid("json") }, scope),
          );
          return c.json({ category }, 201);
        },
      )
  );
}
