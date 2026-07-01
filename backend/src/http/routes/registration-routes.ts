import type { Hono } from "hono";
import { getRegistrationFn } from "../../app/registration/getRegistrationFn";
import { listRegistrationsByEventFn } from "../../app/registration/listRegistrationsByEventFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { createAuthMiddleware, requireScopes } from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

/**
 * Registration-owned enrollment data exposed over REST. Secured by scopes;
 * intended for M2M consumers. Returns registration records referencing the
 * Logto subject — it does NOT embed participant profile data (consumers read
 * that from Logto directly).
 */
export function registerRegistrationRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });

  app.get(
    "/registrations/:id",
    authenticate,
    requireScopes("read:registrations"),
    async (c) => {
      const registration = await getRegistrationFn(
        { id: c.req.param("id") },
        { registrationRepository: dependencies.registrationRepository },
      );
      if (!registration) {
        return c.json({ message: "Registration not found" }, 404);
      }
      return c.json({ registration });
    },
  );

  app.get(
    "/events/:eventId/registrations",
    authenticate,
    requireScopes("read:registrations"),
    async (c) => {
      const registrations = await listRegistrationsByEventFn(
        { eventId: c.req.param("eventId") },
        { registrationRepository: dependencies.registrationRepository },
      );
      return c.json({ registrations });
    },
  );
}
