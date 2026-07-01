import type { Hono } from "hono";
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
 * Event + category endpoints.
 * - Public (no auth): the open-event catalog + categories (anyone can browse).
 * - Admin (`manage:events`): create events/categories, list ALL events.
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

  app.get("/events/:eventId/categories", async (c) => {
    const categories = await listCategoriesByEventFn(
      { eventId: c.req.param("eventId") },
      { categoryRepository: dependencies.categoryRepository },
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
    const event = await createEventFn(parsed.data, {
      eventRepository: dependencies.eventRepository,
    });
    return c.json({ event }, 201);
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
      const event = await updateEventFn(
        { id: c.req.param("id"), input: parsed.data },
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
}
