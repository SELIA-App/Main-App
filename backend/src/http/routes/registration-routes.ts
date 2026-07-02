import type { Hono } from "hono";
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
  updateMyRegistrationSchema,
  updateRegistrationSchema,
} from "../../core";
import {
  createAuthMiddleware,
  requireScopes,
  requireUser,
} from "../middleware/auth-middleware";
import { createProvisioningMiddleware } from "../middleware/provisioning-middleware";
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
    authenticate,
    requireUser(),
    provision,
    async (c) => {
      const parsed = registrationFormSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json(
          { message: "Invalid registration", issues: parsed.error.issues },
          400,
        );
      }
      try {
        const registration = await createRegistrationFn(
          {
            subject: c.get("principal").subject,
            eventId: c.req.param("eventId"),
            form: parsed.data,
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
    authenticate,
    requireUser(),
    async (c) => {
      const registration = await getMyRegistrationFn(
        { subject: c.get("principal").subject, eventId: c.req.param("eventId") },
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
    authenticate,
    requireUser(),
    async (c) => {
      const parsed = updateMyRegistrationSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid update", issues: parsed.error.issues }, 400);
      }
      const registration = await updateMyRegistrationFn(
        {
          subject: c.get("principal").subject,
          eventId: c.req.param("eventId"),
          input: parsed.data,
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
    authenticate,
    requireUser(),
    async (c) => {
      const cancelled = await cancelMyRegistrationFn(
        { subject: c.get("principal").subject, eventId: c.req.param("eventId") },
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
    authenticate,
    requireScopes("manage:registrations"),
    async (c) => {
      const parsed = updateRegistrationSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ message: "Invalid update", issues: parsed.error.issues }, 400);
      }
      const registration = await updateRegistrationFn(
        { id: c.req.param("id"), input: parsed.data },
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

  // Admin: registrations enriched with participant profiles (from Logto).
  app.get(
    "/events/:eventId/participants",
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
