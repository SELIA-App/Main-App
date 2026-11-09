import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { syncParticipantCodeFn } from "../../app/participant/syncParticipantCodeFn";
import { adminUpdateParticipantProfileFn } from "../../app/participant/adminUpdateParticipantProfileFn";
import { createRegistrationFn } from "../../app/registration/createRegistrationFn";
import {
  cancelMyRegistrationFn,
  cancelRegistrationFn,
} from "../../app/registration/cancelRegistrationFns";
import { getRegistrationFn } from "../../app/registration/getRegistrationFn";
import { listParticipantsFn } from "../../app/registration/listParticipantsFn";
import { listRegistrationsByEventFn } from "../../app/registration/listRegistrationsByEventFn";
import {
  getMyRegistrationFn,
  updateMyRegistrationFn,
  withAttendedFn,
} from "../../app/registration/myRegistrationFns";
import {
  setRegistrationStatusFn,
  updateRegistrationFn,
} from "../../app/registration/updateRegistrationFn";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  participantRegistrationResponseSchema,
  registrationFormSchema,
  participantRegistrationProfileSchema,
  registrationResponseSchema,
  teacherSubjectSchema,
  toRegistrationResponse,
  updateMyRegistrationSchema,
  updateRegistrationSchema,
  setRegistrationStatusSchema,
  adminCancelRegistrationSchema,
  cancelMyRegistrationSchema,
  isAtLeastAge,
  listParticipantsQuerySchema,
  PARTICIPANT_LIST_PERMISSIONS,
  participantListSchema,
  participantTableReportSchema,
  type GuardianType,
  type ParticipationRole,
} from "../../core";
import { exportParticipantsFn } from "../../app/registration/exportParticipantsFn";
import { exportParticipantTableFn } from "../../app/registration/exportParticipantTableFn";
import { COLUMN_GROUP_LABELS } from "../../app/export/export-definition";
import {
  participantExportColumns,
  PARTICIPANT_EXPORT_PRESETS,
} from "../../app/export/participant-export-definition";
import {
  exportParticipantsBodySchema,
  exportSchemaResponseSchema,
  mainCategoryChangeConflictSchema,
  patchProfileFieldsSchema,
} from "../openapi/schemas";
import {
  bearer,
  binaryResponse,
  envelope,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateJson,
  validateQuery,
} from "../openapi/helpers";

import {
  requireAnyScope,
  requireScopes,
  requireUser,
} from "../middleware/auth-middleware";
import type { AppEnv } from "../types";

const ACCOMMODATION_DESKS = [
  "accommodation:admin",
  "accommodation:rooms",
  "accommodation:arrivals",
] as const;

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
    return "Преди регистрация попълнете собствено, бащино и фамилно име, рождена дата и пол";
  }

  const isAdultRole = participationRole !== "student";
  if (isAdultRole && !isAtLeastAge(profileResult.data.birthdate, 18)) {
    return "За тази роля участникът трябва да е навършил 18 години";
  }
  if (!isAdultRole && isAtLeastAge(profileResult.data.birthdate, 20)) {
    return "Като ученици могат да се регистрират само участници под 20 години";
  }
  if (
    participationRole === "student" &&
    guardianType === "standalone" &&
    !isAtLeastAge(profileResult.data.birthdate, 18)
  ) {
    return "Ученици под 18 години се регистрират с родител или придружител";
  }
  if (
    participationRole === "teacher" &&
    !teacherSubjectSchema.safeParse(
      profileResult.data.customData.teacherSubject,
    ).success
  ) {
    return "За регистрация като учител посочете предмета, който преподавате";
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
              participantRegistrationResponseSchema,
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403]("Caller is a service, not a user"),
            404: errors[404]("Event"),
            409: errors[409]("Already registered, or registration is closed"),
          },
        }),
        requireUser(),
        validateJson(registrationFormSchema, "Невалидни данни за регистрация"),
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
          // A new registration has not arrived.
          return c.json({
              registration: {
                ...toRegistrationResponse(registration),
                attended: false,
              },
            }, 201);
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
              participantRegistrationResponseSchema,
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
            return c.json(
              { message: "Нямате регистрация за това състезание" },
              404,
            );
          }
          return c.json({
            registration: await withAttendedFn(registration, dependencies),
          });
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
              participantRegistrationResponseSchema,
            ),
            400: errors[400]("Invalid data, or a „само допълнителна“ category as the main one"),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Not registered"),
            409: errors[409]("The main category cannot change while additional participations depend on it"),
          },
        }),
        requireUser(),
        validateJson(updateMyRegistrationSchema, "Невалидни данни за промяна"),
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
              return c.json(
                { message: "Нямате регистрация за това състезание" },
                404,
              );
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
          // The category and the rest are separate rows: write them together.
          const registration = await dependencies.unitOfWork.run((scope) =>
            updateMyRegistrationFn(
              {
                subject: c.get("principal").subject,
                eventId: c.req.param("eventId"),
                input,
              },
              scope,
            ),
          );
          if (!registration) {
            return c.json(
              { message: "Нямате регистрация за това състезание" },
              404,
            );
          }
          return c.json({
            registration: await withAttendedFn(registration, dependencies),
          });
        },
      )

      .post(
        "/events/:eventId/registrations/me/cancel",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Cancel your own registration",
          description:
            "Requires an authenticated user and an open registration period. Saves the cancellation reason and actor.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope(
              "Cancelled registration",
              "registration",
              participantRegistrationResponseSchema,
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Not registered"),
            409: errors[409]("Registration period is closed"),
          },
        }),
        requireUser(),
        validateJson(
          cancelMyRegistrationSchema,
          "Невалидни данни за отказване",
        ),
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
            return c.json(
              { message: "Нямате регистрация за това състезание" },
              404,
            );
          }
          return c.json({
            registration: await withAttendedFn(registration, dependencies),
          });
        },
      )

      // --- Reads + admin edit ---

      .get(
        "/registrations/:id",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Get a registration by id",
          description: "Requires `service:read-registrations`.",
          security: bearer,
          parameters: [pathParam("id", "Registration id.")],
          responses: {
            200: envelope(
              "The registration",
              "registration",
              registrationResponseSchema,
            ),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireScopes("service:read-registrations"),
        async (c) => {
          const registration = await getRegistrationFn(
            { id: c.req.param("id") },
            { registrationRepository: dependencies.registrationRepository },
          );
          if (!registration) {
            return c.json({ message: "Регистрацията не е намерена" }, 404);
          }
          return c.json({ registration: toRegistrationResponse(registration) });
        },
      )

      .post(
        "/registrations/:id/cancel",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Cancel a registration as an administrator",
          description:
            "Requires `events:admin` or `accommodation:admin`. The reason is optional; the actor and timestamp are recorded.",
          security: bearer,
          parameters: [pathParam("id", "Registration id.")],
          responses: {
            200: envelope(
              "Cancelled registration",
              "registration",
              registrationResponseSchema,
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
            409: errors[409]("Registration is already cancelled"),
          },
        }),
        requireAnyScope("events:admin", "accommodation:admin"),
        validateJson(
          adminCancelRegistrationSchema,
          "Невалидни данни за отказване",
        ),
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
            return c.json({ message: "Регистрацията не е намерена" }, 404);
          }
          return c.json({ registration: toRegistrationResponse(registration) });
        },
      )

      .patch(
        "/registrations/:id",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Staff-edit a registration's form fields",
          description:
            "Requires `events:admin` or an accommodation desk (`accommodation:admin`, " +
            "`accommodation:rooms`, `accommodation:arrivals`). Enrollment fields; " +
            "Arrival is recorded at the Registry and the certificate flags have their own write. " +
            "Setting `transportationType` to `personal` also takes the participant off " +
            "their coach; setting `accommodationType` to `personal` takes them out of " +
            "their room. The status has its own route; phone and e-mail are never " +
            "editable by staff. Work submission is managed separately under `scoring:turn-in`. " +
            "A `categoryId` that is „само допълнителна“ is refused (400). Changing the main category " +
            "that additional participations require is refused (409, body `{ message, issues }`: `issues.participations` " +
            "lists all of the person's participations, `issues.affectedParticipationIds` the ones needing a decision) " +
            "until `removeParticipationIds` lists them; those are removed with their scores in the same transaction. " +
            "Changing the main category is also refused (409, `{ message }`) while the main participation is turned in or has scores: the turn-in is removed first.",
          security: bearer,
          parameters: [pathParam("id", "Registration id.")],
          responses: {
            200: envelope(
              "Updated registration",
              "registration",
              registrationResponseSchema,
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403]("Missing permission"),
            404: errors[404]("Registration or participation"),
            409: jsonResponse(
              "Cancelled registration, additional participations affected by a main-category change, or a main participation that is turned in or scored",
              mainCategoryChangeConflictSchema.partial({ issues: true }),
            ),
          },
        }),
        requireAnyScope("events:admin", ...ACCOMMODATION_DESKS),
        validateJson(updateRegistrationSchema, "Невалидни данни за промяна"),
        async (c) => {
          const input = c.req.valid("json");
          const registration = await dependencies.unitOfWork.run((scope) =>
            updateRegistrationFn({ id: c.req.param("id"), input }, scope),
          );
          if (!registration) {
            return c.json({ message: "Регистрацията не е намерена" }, 404);
          }
          return c.json({ registration: toRegistrationResponse(registration) });
        },
      )

      .patch(
        "/registrations/:id/status",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Confirm or waitlist a registration",
          description:
            "Requires `events:admin` or `accommodation:admin`. Cancellation has its own route.",
          security: bearer,
          parameters: [pathParam("id", "Registration id.")],
          responses: {
            200: envelope(
              "Updated registration",
              "registration",
              registrationResponseSchema,
            ),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
            409: errors[409]("Cancelled registrations cannot be changed"),
          },
        }),
        requireAnyScope("events:admin", "accommodation:admin"),
        validateJson(setRegistrationStatusSchema, "Невалиден статус"),
        async (c) => {
          const registration = await setRegistrationStatusFn(
            { id: c.req.param("id"), input: c.req.valid("json") },
            { registrationRepository: dependencies.registrationRepository },
          );
          if (!registration) {
            return c.json({ message: "Регистрацията не е намерена" }, 404);
          }
          return c.json({ registration: toRegistrationResponse(registration) });
        },
      )

      .patch(
        "/registrations/:id/profile",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Correct a participant's personal details",
          description:
            "Requires `events:admin` or an accommodation desk (`accommodation:admin`, `accommodation:rooms`, `accommodation:arrivals`). Updates only given, middle and family name, birthdate and gender in the participant's Logto profile.",
          security: bearer,
          parameters: [pathParam("id", "Registration id.")],
          responses: {
            204: { description: "Participant profile updated" },
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration or participant"),
          },
        }),
        requireAnyScope("events:admin", ...ACCOMMODATION_DESKS),
        validateJson(
          patchProfileFieldsSchema.refine(
            (fields) => Object.keys(fields).length > 0,
            "Посочете поне една промяна",
          ),
          "Невалидни лични данни",
        ),
        async (c) => {
          const updated = await adminUpdateParticipantProfileFn(
            c.req.param("id"),
            c.req.valid("json"),
            {
              registrationRepository: dependencies.registrationRepository,
              participantDirectory: dependencies.participantDirectory,
              loggerService: dependencies.loggerService,
            },
          );
          return updated
            ? c.body(null, 204)
            : c.json({ message: "Регистрацията или участникът не е намерен" }, 404);
        },
      )

      .get(
        "/events/:eventId/registrations",
        describeRoute({
          tags: [Tags.registrations],
          summary: "List an event's registrations",
          description: "Requires `service:read-registrations`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope(
              "Registrations",
              "registrations",
              z.array(registrationResponseSchema),
            ),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("service:read-registrations"),
        async (c) => {
          const registrations = await listRegistrationsByEventFn(
            { eventId: c.req.param("eventId") },
            { registrationRepository: dependencies.registrationRepository },
          );
          return c.json({
            registrations: registrations.map(toRegistrationResponse),
          });
        },
      )

      // The one participant list: field groups follow the caller's permissions.
      .get(
        "/events/:eventId/participants",
        describeRoute({
          tags: [Tags.registrations],
          summary: "List an event's participants (field groups per permission)",
          description:
            "The one participant list (plan §4a, ADR 0002). Each row carries " +
            "Basics plus the field groups unlocked by the caller's permissions " +
            "(`groups` names them; absent groups are omitted). A caller whose " +
            "only list permission is `logistics:boarding` gets just the " +
            "passengers of the coach they escort. Active " +
            "registrations only, unless `includeCancelled=true` (`events:admin` " +
            "only). Requires any permission that unlocks a group: " +
            "`events:admin`, `accommodation:*`, `logistics:*`, " +
            "`scoring:admin|coordinator|turn-in|certificates`, " +
            "`service:read-accommodation`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: jsonResponse("Participants", participantListSchema),
            400: errors[400]("Invalid query parameters"),
            401: errors[401](),
            403: errors[403]("Missing permission, or cancelled rows without `events:admin`"),
          },
        }),
        requireAnyScope(...PARTICIPANT_LIST_PERMISSIONS),
        validateQuery(listParticipantsQuerySchema, "Невалидни параметри"),
        async (c) =>
          c.json(
            await listParticipantsFn(
              {
                eventId: c.req.param("eventId"),
                scopes: c.get("principal").scopes,
                subject: c.get("principal").subject,
                includeCancelled: c.req.valid("query").includeCancelled,
              },
              dependencies,
            ),
          ),
      )

      // Admin: participant export schema & presets metadata
      .get(
        "/events/:eventId/export/participants/schema",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Get participant export columns and presets",
          description:
            "Returns available columns with groups and built-in presets. " +
            "Requires `events:admin`.",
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
        requireScopes("events:admin"),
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
            "Requires `events:admin`.",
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
        requireScopes("events:admin"),
        validateJson(
          exportParticipantsBodySchema,
          "Невалидни настройки за експорт",
        ),
        async (c) => {
          const body = c.req.valid("json");
          const result = await exportParticipantsFn(
            {
              eventId: c.req.param("eventId"),
              columns: body.columns,
              filters: body.filters,
            },
            dependencies,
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

      // The expanded participant table as configured, to Excel (.xlsx)
      .post(
        "/events/:eventId/export/participant-table",
        describeRoute({
          tags: [Tags.registrations],
          summary: "Export the configured participant table to Excel (.xlsx)",
          description:
            "Renders the expanded participant table the caller configured — " +
            "columns, rows in table order, group headings with counts and " +
            "totals, overall totals — as a workbook. The SPA builds the body " +
            "from the participant list it received, so it holds only fields " +
            "the caller may read; the server adds no data. Requires the same " +
            "permissions as `GET /events/:eventId/participants`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: binaryResponse("Excel workbook stream"),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Event"),
          },
        }),
        requireAnyScope(...PARTICIPANT_LIST_PERMISSIONS),
        validateJson(participantTableReportSchema, "Невалидна таблица за експорт"),
        async (c) => {
          const result = await exportParticipantTableFn(
            { eventId: c.req.param("eventId"), report: c.req.valid("json") },
            dependencies,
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
