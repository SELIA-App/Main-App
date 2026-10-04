import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { syncParticipantCodeFn } from "../../app/participant/syncParticipantCodeFn";
import { createRegistrationFn } from "../../app/registration/createRegistrationFn";
import { cancelMyRegistrationFn, cancelRegistrationFn } from "../../app/registration/cancelRegistrationFns";
import { getRegistrationFn } from "../../app/registration/getRegistrationFn";
import { listEventParticipantsFn } from "../../app/registration/listEventParticipantsFn";
import { listRegistrationsByEventFn } from "../../app/registration/listRegistrationsByEventFn";
import {
  getMyRegistrationFn,
  updateMyRegistrationFn,
} from "../../app/registration/myRegistrationFns";
import { updateRegistrationFn } from "../../app/registration/updateRegistrationFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  registrationFormSchema,
  participantRegistrationProfileSchema,
  registrationSchema,
  teacherSubjectSchema,
  updateMyRegistrationSchema,
  updateRegistrationSchema,
  adminCancelRegistrationSchema,
  cancelMyRegistrationSchema,
  isAtLeastAge,
  type GuardianType,
  type ParticipationRole,
} from "../../core";
import { exportParticipantsFn } from "../../app/registration/exportParticipantsFn";
import { COLUMN_GROUP_LABELS } from "../../app/export/export-definition";
import {
  participantExportColumns,
  PARTICIPANT_EXPORT_PRESETS,
} from "../../app/export/participant-export-definition";
import {
  exportParticipantsBodySchema,
  exportSchemaResponseSchema,
  eventParticipantSchema,
} from "../openapi/schemas";
import {
  bearer,
  binaryResponse,
  envelope,
  errors,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";

import { requireScopes, requireUser } from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

async function registrationProfileError(
  dependencies: ServerDependencies,
  subject: string,
  participationRole: ParticipationRole,
  guardianType?: GuardianType | null,
): Promise<string | null> {
  const directory = dependencies.participantDirectory;
  const profile = directory.findByIdFresh
    ? await directory.findByIdFresh(subject)
    : await directory.findById(subject);
  const profileResult = participantRegistrationProfileSchema.safeParse(profile);
  if (!profileResult.success) {
    return "Valid given, middle, and family names, birthdate, and gender are required before registration";
  }

  const isAdultRole = participationRole !== "student";
  if (isAdultRole && !isAtLeastAge(profileResult.data.birthdate, 18)) {
    return "This participation role requires the participant to be at least 18";
  }
  if (!isAdultRole && isAtLeastAge(profileResult.data.birthdate, 20)) {
    return "Student registration is only available to participants under 20";
  }
  if (
    participationRole === "student" &&
    guardianType === "standalone" &&
    !isAtLeastAge(profileResult.data.birthdate, 18)
  ) {
    return "Students under 18 must register with a parent or chaperone";
  }
  if (
    participationRole === "teacher" &&
    !teacherSubjectSchema.safeParse(
      profileResult.data.customData.teacherSubject,
    ).success
  ) {
    return "A valid teacher subject is required before registering as a teacher";
  }
  return null;
}

export function registrationRoutes(dependencies: ServerDependencies) {
  // Self-registration: any logged-in user (not an M2M service) enrolls
  // themselves. No scope required — being an authenticated participant is enough.
  return (
    new Hono<AppEnv>()
      .post(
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
        requireUser(),
        validateJson(registrationFormSchema, "Invalid registration"),
        async (c) => {
          const subject = c.get("principal").subject;
          const form = c.req.valid("json");
          const profileError = await registrationProfileError(
            dependencies,
            subject,
            form.participationRole,
            form.guardianType,
          );
          if (profileError) {
            return c.json({ message: profileError }, 400);
          }

          const payload = {
            subject,
            eventId: c.req.param("eventId"),
            form,
          };
          // Allocating the participant's code (read-then-write on `participants`)
          // and inserting the registration must be atomic; serializable so a
          // concurrent first-registration can't mint two codes for one person.
          const registration = await dependencies.unitOfWork.run(
            (scope) => createRegistrationFn(payload, scope),
            { isolationLevel: "serializable" },
          );
          // After the commit, and best-effort: never fails the registration.
          await syncParticipantCodeFn(
            { subject, code: registration.code },
            {
              participantDirectory: dependencies.participantDirectory,
              loggerService: dependencies.loggerService,
            },
          );
          return c.json({ registration }, 201);
        },
      )

      // --- Participant self-service on their own registration ---

      .get(
        "/events/:eventId/registrations/me",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Get your registration for an event",
          description: "Requires an authenticated user.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope(
              "Your registration",
              "registration",
              registrationSchema,
            ),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Not registered"),
          },
        }),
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
      )

      .patch(
        "/events/:eventId/registrations/me",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Update your own registration",
          description:
            "Requires an authenticated user. Enrollment fields only.",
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
        requireUser(),
        validateJson(updateMyRegistrationSchema, "Invalid update"),
        async (c) => {
          const input = c.req.valid("json");
          if (input.participationRole || input.guardianType) {
            const existing = await getMyRegistrationFn(
              {
                subject: c.get("principal").subject,
                eventId: c.req.param("eventId"),
              },
              { registrationRepository: dependencies.registrationRepository },
            );
            if (!existing) {
              return c.json({ message: "Not registered" }, 404);
            }
            const profileError = await registrationProfileError(
              dependencies,
              c.get("principal").subject,
              input.participationRole ?? existing.participationRole,
              input.guardianType ?? existing.guardianType,
            );
            if (profileError) {
              return c.json({ message: profileError }, 400);
            }
          }
          const registration = await updateMyRegistrationFn(
            {
              subject: c.get("principal").subject,
              eventId: c.req.param("eventId"),
              input,
            },
            {
              registrationRepository: dependencies.registrationRepository,
              transportOptionGroupRepository:
                dependencies.transportOptionGroupRepository,
            },
          );
          if (!registration) {
            return c.json({ message: "Not registered" }, 404);
          }
          return c.json({ registration });
        },
      )

      .post(
        "/events/:eventId/registrations/me/cancel",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Cancel your own registration",
          description: "Requires an authenticated user and an open registration period. Saves the cancellation reason and actor.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope(
              "Cancelled registration",
              "registration",
              registrationSchema,
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Not registered"),
            409: errors[409]("Registration period is closed"),
          },
        }),
        requireUser(),
        validateJson(cancelMyRegistrationSchema, "Invalid cancellation"),
        async (c) => {
          const registration = await dependencies.unitOfWork.run(
            (scope) =>
              cancelMyRegistrationFn(
                {
                  subject: c.get("principal").subject,
                  eventId: c.req.param("eventId"),
                  reason: c.req.valid("json").reason,
                },
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          if (!registration) {
            return c.json({ message: "Not registered" }, 404);
          }
          return c.json({ registration });
        },
      )

      // --- Reads + admin edit ---

      .get(
        "/registrations/:id",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Get a registration by id",
          description: "Requires scope `read:registrations`.",
          security: bearer,
          parameters: [pathParam("id", "Registration id.")],
          responses: {
            200: envelope(
              "The registration",
              "registration",
              registrationSchema,
            ),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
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
      )

      .post(
        "/registrations/:id/cancel",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Cancel a registration as an administrator",
          description: "Requires scope `manage:registrations`. The reason is optional; the actor and timestamp are recorded.",
          security: bearer,
          parameters: [pathParam("id", "Registration id.")],
          responses: {
            200: envelope(
              "Cancelled registration",
              "registration",
              registrationSchema,
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
            409: errors[409]("Registration is already cancelled"),
          },
        }),
        requireScopes("manage:registrations"),
        validateJson(adminCancelRegistrationSchema, "Invalid cancellation"),
        async (c) => {
          const registration = await dependencies.unitOfWork.run(
            (scope) =>
              cancelRegistrationFn(
                {
                  id: c.req.param("id"),
                  actorSubject: c.get("principal").subject,
                  reason: c.req.valid("json").reason,
                },
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          if (!registration) {
            return c.json({ message: "Registration not found" }, 404);
          }
          return c.json({ registration });
        },
      )

      .patch(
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
            409: errors[409]("Cancelled registrations cannot be edited"),
          },
        }),
        requireScopes("manage:registrations"),
        validateJson(updateRegistrationSchema, "Invalid update"),
        async (c) => {
          const registration = await updateRegistrationFn(
            { id: c.req.param("id"), input: c.req.valid("json") },
            {
              registrationRepository: dependencies.registrationRepository,
              transportOptionGroupRepository:
                dependencies.transportOptionGroupRepository,
            },
          );
          if (!registration) {
            return c.json({ message: "Registration not found" }, 404);
          }
          return c.json({ registration });
        },
      )

      .get(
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
        requireScopes("read:registrations"),
        async (c) => {
          const registrations = await listRegistrationsByEventFn(
            { eventId: c.req.param("eventId") },
            { registrationRepository: dependencies.registrationRepository },
          );
          return c.json({ registrations });
        },
      )

      // Admin: registrations enriched with participant profiles (from Logto).
      .get(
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
      )

      // Admin: participant export schema & presets metadata
      .get(
        "/events/:eventId/export/participants/schema",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Get participant export columns and presets",
          description:
            "Returns available columns with groups and built-in presets. " +
            "Requires scope `manage:registrations`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope(
              "Export schema",
              "schema",
              exportSchemaResponseSchema,
            ),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("manage:registrations"),
        async (c) => {
          const columns = participantExportColumns.map((col) => ({
            id: col.id,
            label: col.label,
            group: col.group,
            groupLabel: COLUMN_GROUP_LABELS[col.group] ?? col.group,
            defaultSelected: col.defaultSelected !== false,
          }));

          return c.json({
            schema: {
              columns,
              presets: PARTICIPANT_EXPORT_PRESETS,
            },
          });
        },
      )

      // Admin: export event participants to Excel (.xlsx)
      .post(
        "/events/:eventId/export/participants",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Export event participants to Excel (.xlsx)",
          description:
            "Generates an Excel workbook of event participants with custom columns and filters. " +
            "Requires scope `manage:registrations`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: binaryResponse(
              "Excel workbook stream",
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Event"),
          },
        }),
        requireScopes("manage:registrations"),
        validateJson(exportParticipantsBodySchema, "Invalid export options"),
        async (c) => {
          const body = c.req.valid("json");
          const result = await exportParticipantsFn(
            {
              eventId: c.req.param("eventId"),
              columns: body.columns,
              filters: body.filters,
            },
            {
              registrationRepository: dependencies.registrationRepository,
              participantDirectory: dependencies.participantDirectory,
              schoolRepository: dependencies.schoolRepository,
              categoryRepository: dependencies.categoryRepository,
              subcategoryRepository: dependencies.subcategoryRepository,
              eventRepository: dependencies.eventRepository,
            },
          );

          c.header(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          );
          c.header(
            "Content-Disposition",
            `attachment; filename="${result.filename}"`,
          );
          return c.body(result.buffer as any, 200);
        },
      )
  );
}

