import type { Hono } from "hono";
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
  EventSlugConflictError,
  EventTypeNotFoundError,
} from "../../app/event/createEventFn";
import { deleteEventFn } from "../../app/event/deleteEventFn";
import { getEventFn } from "../../app/event/getEventFn";
import { listEventsFn } from "../../app/event/listEventsFn";
import { listOpenEventsFn } from "../../app/event/listOpenEventsFn";
import { updateEventFn } from "../../app/event/updateEventFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createCategoryBodySchema,
  createEventInputSchema,
  updateEventInputSchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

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

  app.get("/events", async (c) => {
    const events = await listOpenEventsFn({
      eventRepository: dependencies.eventRepository,
    });
    return c.json({ events });
  });

  app.get("/events/:id", async (c) => {
    const event = await getEventFn(
      { id: c.req.param("id") },
      { eventRepository: dependencies.eventRepository },
    );
    if (!event) {
      return c.json({ message: "Event not found" }, 404);
    }
    return c.json({ event });
  });

  // `?scope=own` returns only the event's own categories (empty = still using
  // type defaults); default resolves to own-or-type-default for the register flow.
  app.get("/events/:eventId/categories", async (c) => {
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
  });

  // --- Admin ---

  app.get(
    "/admin/events",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const events = await listEventsFn({
        eventRepository: dependencies.eventRepository,
      });
      return c.json({ events });
    },
  );

  app.post("/events", authenticate, requireScopes("manage:events"), async (c) => {
    const parsed = createEventInputSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) {
      return c.json({ message: "Invalid event", issues: parsed.error.issues }, 400);
    }
    try {
      const event = await createEventFn(parsed.data, {
        eventRepository: dependencies.eventRepository,
        eventTypeRepository: dependencies.eventTypeRepository,
      });
      return c.json({ event }, 201);
    } catch (error) {
      if (error instanceof EventSlugConflictError) {
        return c.json({ message: error.message }, 409);
      }
      if (error instanceof EventTypeNotFoundError) {
        return c.json({ message: error.message }, 400);
      }
      throw error;
    }
  });

  app.patch(
    "/events/:id",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const parsed = updateEventInputSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid event", issues: parsed.error.issues }, 400);
      }
      try {
        const event = await updateEventFn(
          { id: c.req.param("id"), input: parsed.data },
          { eventRepository: dependencies.eventRepository },
        );
        if (!event) {
          return c.json({ message: "Event not found" }, 404);
        }
        return c.json({ event });
      } catch (error) {
        if (error instanceof EventSlugConflictError) {
          return c.json({ message: error.message }, 409);
        }
        throw error;
      }
    },
  );

  app.delete(
    "/events/:id",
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
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const parsed = createCategoryBodySchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid category", issues: parsed.error.issues }, 400);
      }
      const category = await createCategoryFn(
        { eventId: c.req.param("eventId"), ...parsed.data },
        { categoryRepository: dependencies.categoryRepository },
      );
      return c.json({ category }, 201);
    },
  );

  // Materialize the event's categories from its type's default templates.
  app.post(
    "/events/:eventId/categories/copy-defaults",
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
