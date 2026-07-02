import type { Hono } from "hono";
import { createCategoryFn } from "../../app/category/createCategoryFn";
import { listCategoriesByEventTypeFn } from "../../app/category/listCategoriesByEventTypeFn";
import {
  createEventTypeFn,
  deleteEventTypeFn,
  listEventTypesFn,
  updateEventTypeFn,
} from "../../app/event-type/eventTypeFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createCategoryBodySchema,
  createEventTypeInputSchema,
  updateEventTypeInputSchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

/**
 * Event types + their categories.
 * - Public reads (reference data used by admin and the register flow).
 * - Admin writes (`manage:events`).
 */
export function registerEventTypeRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  app.get("/event-types", async (c) => {
    const eventTypes = await listEventTypesFn({
      eventTypeRepository: dependencies.eventTypeRepository,
    });
    return c.json({ eventTypes });
  });

  app.post(
    "/event-types",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const parsed = createEventTypeInputSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid event type", issues: parsed.error.issues }, 400);
      }
      const eventType = await createEventTypeFn(parsed.data, {
        eventTypeRepository: dependencies.eventTypeRepository,
      });
      return c.json({ eventType }, 201);
    },
  );

  app.patch(
    "/event-types/:id",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      const parsed = updateEventTypeInputSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid event type", issues: parsed.error.issues }, 400);
      }
      const eventType = await updateEventTypeFn(
        { id: c.req.param("id"), input: parsed.data },
        { eventTypeRepository: dependencies.eventTypeRepository },
      );
      if (!eventType) {
        return c.json({ message: "Event type not found" }, 404);
      }
      return c.json({ eventType });
    },
  );

  app.delete(
    "/event-types/:id",
    authenticate,
    requireScopes("manage:events"),
    async (c) => {
      await deleteEventTypeFn(
        { id: c.req.param("id") },
        { eventTypeRepository: dependencies.eventTypeRepository },
      );
      return c.body(null, 204);
    },
  );

  app.get("/event-types/:typeId/categories", async (c) => {
    const categories = await listCategoriesByEventTypeFn(
      { eventTypeId: c.req.param("typeId") },
      { categoryRepository: dependencies.categoryRepository },
    );
    return c.json({ categories });
  });

  app.post(
    "/event-types/:typeId/categories",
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
        { eventTypeId: c.req.param("typeId"), ...parsed.data },
        { categoryRepository: dependencies.categoryRepository },
      );
      return c.json({ category }, 201);
    },
  );
}
