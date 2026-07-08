import type { Hono } from "hono";
import { getAccountLinkingOptionsFn } from "../../app/account/getAccountLinkingOptionsFn";
import { getParticipantProfileFn } from "../../app/participant/getParticipantProfileFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { createAuthMiddleware } from "../middleware/auth-middleware";
import { createProvisioningMiddleware } from "../middleware/provisioning-middleware";
import type { AppEnv } from "../types";

/**
 * Authenticated, user-facing endpoints. `/me` returns the resolved principal;
 * `/me/profile` resolves the caller's participant profile from Logto via the
 * ParticipantDirectory port (never from local storage). Lazy provisioning runs
 * after authentication.
 */
export function registerMeRoutes(
  app: Hono<AppEnv>,
  dependencies: ServerDependencies,
): void {
  const authenticate = createAuthMiddleware({
    tokenVerifier: dependencies.tokenVerifier,
    loggerService: dependencies.loggerService,
  });
  const provision = createProvisioningMiddleware({
    participantRepository: dependencies.participantRepository,
    loggerService: dependencies.loggerService,
  });

  app.get("/me", authenticate, provision, (c) => {
    return c.json({ principal: c.get("principal") });
  });

  app.get("/me/profile", authenticate, provision, async (c) => {
    const principal = c.get("principal");
    const profile = await getParticipantProfileFn(
      { subject: principal.subject },
      {
        participantDirectory: dependencies.serviceHost.getParticipantDirectory(),
        loggerService: dependencies.loggerService,
      },
    );

    if (!profile) {
      return c.json({ message: "Participant not found" }, 404);
    }
    return c.json({ profile });
  });

  // Whether social linking is enabled + which connectors to offer. Proxied
  // here (same origin as the SPA) because Logto's `.well-known` config isn't
  // CORS-readable from the browser. The sensitive link/unlink calls still go
  // client → Logto directly (that Account API surface *is* CORS-enabled).
  app.get("/me/account/linking", authenticate, async (c) => {
    const options = await getAccountLinkingOptionsFn({
      accountCenterDirectory: dependencies.serviceHost.getAccountCenterDirectory(),
      loggerService: dependencies.loggerService,
    });
    return c.json(options);
  });
}
