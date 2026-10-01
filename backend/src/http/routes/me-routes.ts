import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { getAccountLinkingOptionsFn } from "../../app/account/getAccountLinkingOptionsFn";
import { getParticipantProfileFn } from "../../app/participant/getParticipantProfileFn";
import { listMyRegistrationsFn } from "../../app/registration/myRegistrationFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { registrationSchema } from "../../core";
import { bearer, envelope, errors, Tags, validateJson } from "../openapi/helpers";
import {
  accountLinkingOptionsSchema,
  participantProfileSchema,
  patchProfileFieldsSchema,
  principalSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";
import { patchParticipantProfileFn } from "@/app/participant/patchParticipantProfileFn";
import { requireUser } from "../middleware/auth-middleware";

/**
 * Authenticated, user-facing endpoints. `/me` returns the resolved principal;
 * `/me/profile` resolves the caller's participant profile from Logto via the
 * ParticipantDirectory port (never from local storage). Lazy provisioning runs
 * after authentication.
 */
export function meRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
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
      (c) => {
        return c.json({ principal: c.get("principal") });
      },
    )

    .get(
      "/me/registrations",
      describeRoute({
        tags: [Tags.me],
        summary: "Caller's registrations across all events",
        description:
          "Returns all registrations belonging to the authenticated user.",
        security: bearer,
        responses: {
          200: envelope(
            "Caller's registrations",
            "registrations",
            z.array(registrationSchema),
          ),
          401: errors[401](),
        },
      }),
      requireUser(),
      async (c) => {
        const principal = c.get("principal");
        const registrations = await listMyRegistrationsFn(
          { subject: principal.subject },
          { registrationRepository: dependencies.registrationRepository },
        );
        return c.json({ registrations });
      },
    )

    .get(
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
    )

    .patch(
      "/me/profile",
      describeRoute({
        tags: [Tags.me],
        summary: "Patch the caller's participant profile fields",
        description:
          "Patches the caller's participant profile fields from Logto (source of truth).",
        security: bearer,
        responses: {
          204: { description: "The fields were patched successfully" },
          401: errors[401](),
          404: errors[404]("Participant"),
          500: errors[500]()
        },
      }),
      requireUser(),
      validateJson(patchProfileFieldsSchema, "Invalid profile fields"),
      async (c) => {
        const principal = c.get("principal");
        
        try {
          const didPatch = await patchParticipantProfileFn(
            { subject: principal.subject, fields: c.req.valid("json") },
            {
              participantDirectory:
                dependencies.serviceHost.getParticipantDirectory(),
              loggerService: dependencies.loggerService,
            },
          );

          return didPatch
            ? c.body(null, 204)
            : c.json({ message: "Participant was not found." }, 404);
        } catch {
          return c.json({ message: "An internal server error occured." }, 500);
        }
      },
    )

    .get(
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
