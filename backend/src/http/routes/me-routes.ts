import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { getAccountLinkingOptionsFn } from "../../app/account/getAccountLinkingOptionsFn";
import { getParticipantProfileFn } from "../../app/participant/getParticipantProfileFn";
import {
  listMyRegistrationsFn,
  withAttendedFn,
} from "../../app/registration/myRegistrationFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import { participantRegistrationSchema, teacherSubjectSchema } from "../../core";
import {
  bearer,
  envelope,
  errors,
  jsonResponse,
  Tags,
  validateJson,
} from "../openapi/helpers";
import { findActiveScheduleEventFn } from "../../app/schedule/portalFns";
import {
  accountLinkingOptionsSchema,
  participantProfileSchema,
  patchProfileFieldsSchema,
  principalSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";
import { patchParticipantProfileFn } from "@/app/participant/patchParticipantProfileFn";
import { setTeacherSubjectFn } from "@/app/participant/setTeacherSubjectFn";
import { requireUser } from "../middleware/auth-middleware";

/**
 * Authenticated, user-facing endpoints. `/me` returns the resolved principal;
 * `/me/profile` resolves the caller's participant profile from Logto via the
 * ParticipantDirectory port (never from local storage). Personal details can
 * only be filled in once — `PATCH /me/profile` rejects changes to set fields.
 * Lazy provisioning runs after authentication.
 */
export function meRoutes(dependencies: ServerDependencies) {
  return new Hono<AppEnv>()
    .get(
      "/me",
      describeRoute({
        tags: [Tags.me],
        summary: "Resolved caller identity",
        description:
          "Returns the authenticated principal derived from the token, and `activeScheduleEventId`: the event whose Schedule the Portal should open (exactly one event with a non-cancelled registration of the caller, running today in Europe/Sofia, with a visible Schedule), else null.",
        security: bearer,
        responses: {
          200: jsonResponse(
            "The caller's principal and the active-contest hint",
            z.object({
              principal: principalSchema,
              activeScheduleEventId: z.uuid().nullable(),
            }),
          ),
          401: errors[401](),
        },
      }),
      async (c) => {
        const principal = c.get("principal");
        const activeScheduleEventId =
          principal.type === "user"
            ? await findActiveScheduleEventFn(
                { subject: principal.subject },
                dependencies,
              )
            : null;
        return c.json({ principal, activeScheduleEventId });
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
            z.array(participantRegistrationSchema),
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
        return c.json({
          registrations: await Promise.all(
            registrations.map((registration) =>
              withAttendedFn(registration, dependencies),
            ),
          ),
        });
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
          return c.json({ message: "Участникът не е намерен" }, 404);
        }
        return c.json({ profile });
      },
    )

    .patch(
      "/me/profile",
      describeRoute({
        tags: [Tags.me],
        summary: "Fill in the caller's missing personal details",
        description:
          "Sets personal details in Logto (source of truth) that the caller hasn't filled in yet, e.g. during the first registration. Fields that already have a value can't be changed (409); re-sending the same value is accepted.",
        security: bearer,
        responses: {
          204: { description: "The missing fields were filled in" },
          400: errors[400](),
          401: errors[401](),
          404: errors[404]("Participant"),
          409: errors[409]("A field that is already set would change"),
        },
      }),
      requireUser(),
      validateJson(patchProfileFieldsSchema, "Невалидни лични данни"),
      async (c) => {
        const didPatch = await patchParticipantProfileFn(
          { subject: c.get("principal").subject, fields: c.req.valid("json") },
          {
            participantDirectory:
              dependencies.serviceHost.getParticipantDirectory(),
            loggerService: dependencies.loggerService,
          },
        );

        return didPatch
          ? c.body(null, 204)
          : c.json({ message: "Участникът не е намерен" }, 404);
      },
    )

    .put(
      "/me/teacher-subject",
      describeRoute({
        tags: [Tags.me],
        summary: "Set the caller's teacher subject",
        description:
          "Stores the subject a teacher teaches in their Logto `customData` (required before registering as a teacher). Written server-side so `customData` stays read-only for participants in Logto.",
        security: bearer,
        responses: {
          204: { description: "The teacher subject was stored" },
          400: errors[400](),
          401: errors[401](),
          404: errors[404]("Participant"),
        },
      }),
      requireUser(),
      validateJson(
        z.object({ teacherSubject: teacherSubjectSchema }),
        "Невалиден предмет",
      ),
      async (c) => {
        const didSet = await setTeacherSubjectFn(
          {
            subject: c.get("principal").subject,
            teacherSubject: c.req.valid("json").teacherSubject,
          },
          {
            participantDirectory:
              dependencies.serviceHost.getParticipantDirectory(),
            loggerService: dependencies.loggerService,
          },
        );

        return didSet
          ? c.body(null, 204)
          : c.json({ message: "Участникът не е намерен" }, 404);
      },
    )

    .get(
      "/me/participant-code",
      describeRoute({
        tags: [Tags.me],
        summary: "Caller's participant code",
        description:
          "The caller's global 5-digit participant code, or null before their first registration.",
        security: bearer,
        responses: {
          200: envelope(
            "Participant code",
            "participantCode",
            z.string().nullable(),
          ),
          401: errors[401](),
        },
      }),
      async (c) => {
        const participant =
          await dependencies.participantRepository.findBySubject(
            c.get("principal").subject,
          );
        return c.json({ participantCode: participant?.code ?? null });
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
