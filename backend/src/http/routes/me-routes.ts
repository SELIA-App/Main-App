import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { getAccountLinkingOptionsFn } from "../../app/account/getAccountLinkingOptionsFn";
import { getParticipantProfileFn } from "../../app/participant/getParticipantProfileFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { createAuthMiddleware } from "../middleware/auth-middleware";
import { createProvisioningMiddleware } from "../middleware/provisioning-middleware";
import { bearer, envelope, errors, Tags } from "../openapi/helpers";
import {
  accountLinkingOptionsSchema,
  participantProfileSchema,
  principalSchema,
} from "../openapi/schemas";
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

  app.get(
    "/me",
    describeRoute({
      tags: [Tags.me],
      summary: "Resolved caller identity",
      description:
        "Returns the authenticated principal derived from the token.",
      security: bearer,
      responses: {
        200: envelope("The caller's principal", "principal", principalSchema),
        401: errors[401](),
      },
    }),
    authenticate,
    provision,
    (c) => {
      return c.json({ principal: c.get("principal") });
    },
  );

  app.get(
    "/me/profile",
    describeRoute({
      tags: [Tags.me],
      summary: "Caller's participant profile",
      description:
        "Resolves the caller's participant profile from Logto (source of truth).",
      security: bearer,
      responses: {
        200: envelope(
          "Participant profile",
          "profile",
          participantProfileSchema,
        ),
        401: errors[401](),
        404: errors[404]("Participant"),
      },
    }),
    authenticate,
    provision,
    async (c) => {
      const principal = c.get("principal");
      const profile = await getParticipantProfileFn(
        { subject: principal.subject },
        {
          participantDirectory:
            dependencies.serviceHost.getParticipantDirectory(),
          loggerService: dependencies.loggerService,
        },
      );

      if (!profile) {
        return c.json({ message: "Participant not found" }, 404);
      }
      return c.json({ profile });
    },
  );

  app.get(
    "/me/account/linking",
    describeRoute({
      tags: [Tags.me],
      summary: "Social account-linking options",
      description:
        "Whether self-service social linking is enabled and which connectors to offer. Proxied here (same origin as the SPA) because Logto's `.well-known` config isn't CORS-readable from the browser; the sensitive link/unlink calls still go client → Logto directly.",
      security: bearer,
      responses: {
        200: envelope(
          "Linking availability + connectors",
          "linking",
          accountLinkingOptionsSchema,
        ),
        401: errors[401](),
      },
    }),
    authenticate,
    async (c) => {
      const linking = await getAccountLinkingOptionsFn({
        accountCenterDirectory:
          dependencies.serviceHost.getAccountCenterDirectory(),
        loggerService: dependencies.loggerService,
      });
      return c.json({ linking });
    },
  );
}
