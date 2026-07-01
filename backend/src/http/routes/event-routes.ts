import type { Hono } from "hono";
import { getEventFn } from "../../app/event/getEventFn";
import { listEventsFn } from "../../app/event/listEventsFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { createAuthMiddleware, requireScopes } from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

/**
 * Registration-owned event data exposed over REST. Secured by scopes; intended
 * for M2M consumers (and authorized users). Read-only.
 */
export function registerEventRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  app.get("/events", authenticate, requireScopes("read:events"), async (c) => {
    const events = await listEventsFn({
      eventRepository: dependencies.eventRepository,
    });
    return c.json({ events });
  });

  app.get(
    "/events/:id",
    authenticate,
    requireScopes("read:events"),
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
}
