import type { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import {
  createRegistrationFn,
  EventNotFoundError,
  RegistrationClosedError,
  RegistrationConflictError,
} from "../../app/registration/createRegistrationFn";
import { getRegistrationFn } from "../../app/registration/getRegistrationFn";
import { listEventParticipantsFn } from "../../app/registration/listEventParticipantsFn";
import { listRegistrationsByEventFn } from "../../app/registration/listRegistrationsByEventFn";
import {
  cancelMyRegistrationFn,
  getMyRegistrationFn,
  updateMyRegistrationFn,
} from "../../app/registration/myRegistrationFns";
import { updateRegistrationFn } from "../../app/registration/updateRegistrationFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  registrationFormSchema,
  registrationSchema,
  updateMyRegistrationSchema,
  updateRegistrationSchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
  requireUser,
} from "../middleware/auth-middleware";
import { createProvisioningMiddleware } from "../middleware/provisioning-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import { eventParticipantSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

export function registerRegistrationRoutes(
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

  // Self-registration: any logged-in user (not an M2M service) enrolls
  // themselves. No scope required — being an authenticated participant is enough.
  app.post(
    "/events/:eventId/registrations",
    describeRoute({
      tags: [Tags.registrations],
      summary: "Register yourself for an event",
      description:
        "Self-registration. Requires an authenticated user (not an M2M service); " +
        "no scope needed. The subject comes from the token.",
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        201: envelope(
          "Created registration",
          "registration",
          registrationSchema,
        ),
        400: errors[400](),
        401: errors[401](),
        403: errors[403]("Caller is a service, not a user"),
        404: errors[404]("Event"),
        409: errors[409]("Already registered, or registration is closed"),
      },
    }),
    authenticate,
    requireUser(),
    provision,
    validateJson(registrationFormSchema, "Invalid registration"),
    async (c) => {
      try {
        const registration = await createRegistrationFn(
          {
            subject: c.get("principal").subject,
            eventId: c.req.param("eventId"),
            form: c.req.valid("json"),
          },
          {
            registrationRepository: dependencies.registrationRepository,
            eventRepository: dependencies.eventRepository,
          },
        );
        return c.json({ registration }, 201);
      } catch (error) {
        if (error instanceof EventNotFoundError) {
          return c.json({ message: error.message }, 404);
        }
        if (
          error instanceof RegistrationConflictError ||
          error instanceof RegistrationClosedError
        ) {
          return c.json({ message: error.message }, 409);
        }
        throw error;
      }
    },
  );

  // --- Participant self-service on their own registration ---

  app.get(
    "/events/:eventId/registrations/me",
    describeRoute({
      tags: [Tags.registrations],
      summary: "Get your registration for an event",
      description: "Requires an authenticated user.",
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope("Your registration", "registration", registrationSchema),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Not registered"),
      },
    }),
    authenticate,
    requireUser(),
    async (c) => {
      const registration = await getMyRegistrationFn(
        {
          subject: c.get("principal").subject,
          eventId: c.req.param("eventId"),
        },
        { registrationRepository: dependencies.registrationRepository },
      );
      if (!registration) {
        return c.json({ message: "Not registered" }, 404);
      }
      return c.json({ registration });
    },
  );

  app.patch(
    "/events/:eventId/registrations/me",
    describeRoute({
      tags: [Tags.registrations],
      summary: "Update your own registration",
      description: "Requires an authenticated user. Enrollment fields only.",
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope(
          "Updated registration",
          "registration",
          registrationSchema,
        ),
        400: errors[400](),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Not registered"),
      },
    }),
    authenticate,
    requireUser(),
    validateJson(updateMyRegistrationSchema, "Invalid update"),
    async (c) => {
      const registration = await updateMyRegistrationFn(
        {
          subject: c.get("principal").subject,
          eventId: c.req.param("eventId"),
          input: c.req.valid("json"),
        },
        { registrationRepository: dependencies.registrationRepository },
      );
      if (!registration) {
        return c.json({ message: "Not registered" }, 404);
      }
      return c.json({ registration });
    },
  );

  app.delete(
    "/events/:eventId/registrations/me",
    describeRoute({
      tags: [Tags.registrations],
      summary: "Cancel your own registration",
      description: "Requires an authenticated user.",
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        204: noContent,
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Not registered"),
      },
    }),
    authenticate,
    requireUser(),
    async (c) => {
      const cancelled = await cancelMyRegistrationFn(
        {
          subject: c.get("principal").subject,
          eventId: c.req.param("eventId"),
        },
        { registrationRepository: dependencies.registrationRepository },
      );
      if (!cancelled) {
        return c.json({ message: "Not registered" }, 404);
      }
      return c.body(null, 204);
    },
  );

  // --- Reads + admin edit ---

  app.get(
    "/registrations/:id",
    describeRoute({
      tags: [Tags.registrations],
      summary: "Get a registration by id",
      description: "Requires scope `read:registrations`.",
      security: bearer,
      parameters: [pathParam("id", "Registration id.")],
      responses: {
        200: envelope("The registration", "registration", registrationSchema),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Registration"),
      },
    }),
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

  app.patch(
    "/registrations/:id",
    describeRoute({
      tags: [Tags.registrations],
      summary: "Admin-edit a registration",
      description:
        "Requires scope `manage:registrations`. Enrollment fields plus status/attendance.",
      security: bearer,
      parameters: [pathParam("id", "Registration id.")],
      responses: {
        200: envelope(
          "Updated registration",
          "registration",
          registrationSchema,
        ),
        400: errors[400](),
        401: errors[401](),
        403: errors[403](),
        404: errors[404]("Registration"),
      },
    }),
    authenticate,
    requireScopes("manage:registrations"),
    validateJson(updateRegistrationSchema, "Invalid update"),
    async (c) => {
      const registration = await updateRegistrationFn(
        { id: c.req.param("id"), input: c.req.valid("json") },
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
    describeRoute({
      tags: [Tags.registrations],
      summary: "List an event's registrations",
      description: "Requires scope `read:registrations`.",
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope(
          "Registrations",
          "registrations",
          z.array(registrationSchema),
        ),
        401: errors[401](),
        403: errors[403](),
      },
    }),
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

  // Admin: registrations enriched with participant profiles (from Logto).
  app.get(
    "/events/:eventId/participants",
    describeRoute({
      tags: [Tags.registrations],
      summary: "List an event's participants (enriched)",
      description:
        "Registrations enriched with each participant's Logto profile. " +
        "Requires scope `manage:registrations`.",
      security: bearer,
      parameters: [pathParam("eventId", "Event id.")],
      responses: {
        200: envelope(
          "Participants",
          "participants",
          z.array(eventParticipantSchema),
        ),
        401: errors[401](),
        403: errors[403](),
      },
    }),
    authenticate,
    requireScopes("manage:registrations"),
    async (c) => {
      const participants = await listEventParticipantsFn(
        { eventId: c.req.param("eventId") },
        {
          registrationRepository: dependencies.registrationRepository,
          participantDirectory: dependencies.participantDirectory,
        },
      );
      return c.json({ participants });
    },
  );
}
