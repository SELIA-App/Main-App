import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
  issueBadgeFn,
  setArrivalStatusFn,
  setAttendanceIntentFn,
  setBoardingFn,
  setCallStatusFn,
  setParticipantPaymentFn,
  setStaffNoteFn,
} from "../../app/accommodation/logisticsFns";
import { listOperationalParticipantsFn } from "../../app/accommodation/viewFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  issueBadgeBodySchema,
  participantLogisticsSchema,
  participantPaymentSchema,
  setArrivalStatusBodySchema,
  setAttendanceIntentBodySchema,
  setBoardingBodySchema,
  setCallStatusBodySchema,
  setParticipantPaymentBodySchema,
  setStaffNoteBodySchema,
} from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import { operationalViewSchema } from "../openapi/schemas";
import type { AppEnv } from "../types";

/**
 * The day-of operational surface: the shared participant projection every view
 * renders, plus the state each view is allowed to write.
 *
 * Reads are one endpoint for all four roles (`requireAnyScope`) because the
 * admissioner desk, the two bus screens and the hotel table are the same
 * population with different columns. Writes are split per role, so a coach
 * conductor cannot mark people arrived and an admissioner cannot rewrite rooms.
 */
export function accommodationOpsRoutes(dependencies: ServerDependencies) {
  const ALL_OPERATIONAL = [
    "accommodation:admin",
    "accommodation:rooms",
    "accommodation:arrivals",
    "logistics:admin",
    "logistics:boarding",
    "service:read-accommodation",
  ] as const;
  // The desks that work the participant list itself (legacy admin / hotel /
  // registrar): attendance intent, call status and the staff note.
  const STAFF_DESKS = [
    "accommodation:admin",
    "accommodation:rooms",
    "accommodation:arrivals",
  ] as const;

  return (
    new Hono<AppEnv>()
      .get(
        "/events/:eventId/accommodation/participants",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "The operational participant list (all four views read this)",
          description:
            "Requires any `accommodation:*` or `logistics:*` permission, or " +
            "`service:read-accommodation`. Each row " +
            "carries the participant's Logto profile, travel group, hotel, room, " +
            "coach, presence state and payment state. Filtering and search are " +
            "client-side — the population is a few hundred rows and every view " +
            "filters differently.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Participants", "view", operationalViewSchema),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireAnyScope(...ALL_OPERATIONAL),
        async (c) =>
          c.json({
            view: await listOperationalParticipantsFn(
              { eventId: c.req.param("eventId") },
              dependencies,
            ),
          }),
      )

      // --- Admissioner -----------------------------------------------------
      .post(
        "/events/:eventId/participants/:registrationId/arrival",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Set a participant's arrival status",
          description:
            "Requires `accommodation:arrivals` or `accommodation:admin`. Projects the desk's single dropdown " +
            "(`not_boarded` / `boarded` / `arrived` / `not_coming`) onto the stored " +
            "facts. `not_coming` is a logistics flag — it does NOT cancel the " +
            "registration.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("State", "logistics", participantLogisticsSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireAnyScope("accommodation:arrivals", "accommodation:admin"),
        validateJson(setArrivalStatusBodySchema, "Невалиден статус на пристигане"),
        async (c) => {
          const logistics = await setArrivalStatusFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              status: c.req.valid("json").status,
              actor: c.get("principal").subject,
              at: new Date(),
            },
            dependencies,
          );
          return c.json({ logistics });
        },
      )

      .post(
        "/events/:eventId/participants/:registrationId/badge",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Record a badge handover",
          description:
            "Requires `accommodation:arrivals` or `accommodation:admin`. Issuing a badge also marks the " +
            "participant arrived — they cannot collect one without being present. " +
            "Send `issued: false` to undo.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("State", "logistics", participantLogisticsSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireAnyScope("accommodation:arrivals", "accommodation:admin"),
        validateJson(issueBadgeBodySchema, "Невалидна промяна на бадж"),
        async (c) => {
          const logistics = await issueBadgeFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              issued: c.req.valid("json").issued,
              actor: c.get("principal").subject,
              at: new Date(),
            },
            dependencies,
          );
          return c.json({ logistics });
        },
      )

      // --- Bus -------------------------------------------------------------
      .post(
        "/events/:eventId/participants/:registrationId/boarding",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Mark a participant aboard (or correct a mis-scan)",
          description:
            "Requires `logistics:boarding` or `logistics:admin`. Only touches the boarding stamp, so " +
            "it can't clobber an arrival recorded at the desk.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("State", "logistics", participantLogisticsSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireAnyScope("logistics:boarding", "logistics:admin"),
        validateJson(setBoardingBodySchema, "Невалидна промяна на качване"),
        async (c) => {
          const logistics = await setBoardingFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              boarded: c.req.valid("json").boarded,
              actor: c.get("principal").subject,
              at: new Date(),
            },
            dependencies,
          );
          return c.json({ logistics });
        },
      )

      // --- Shared operational writes ---------------------------------------
      .patch(
        "/events/:eventId/participants/:registrationId/attendance-intent",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Set whether a participant is still expected",
          description:
            "Requires `accommodation:admin`, `accommodation:rooms` or " +
            "`accommodation:arrivals` — the hotel table's 'ЩЕ ДОЙДЕ?' toggle and the desk " +
            "both set it. Never a registration cancellation.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("State", "logistics", participantLogisticsSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireAnyScope(...STAFF_DESKS),
        validateJson(setAttendanceIntentBodySchema, "Невалиден отговор за присъствие"),
        async (c) => {
          const logistics = await setAttendanceIntentFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              willAttend: c.req.valid("json").willAttend,
            },
            dependencies,
          );
          return c.json({ logistics });
        },
      )

      .patch(
        "/events/:eventId/participants/:registrationId/call-status",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Record whether staff have reached a participant by phone",
          description:
            "Requires `accommodation:admin`, `accommodation:rooms` or " +
            "`accommodation:arrivals`. Send the target state (`not_called` / " +
            "`call_again` / `called`); the server never cycles it.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("State", "logistics", participantLogisticsSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireAnyScope(...STAFF_DESKS),
        validateJson(setCallStatusBodySchema, "Невалиден статус на обаждане"),
        async (c) => {
          const logistics = await setCallStatusFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              callStatus: c.req.valid("json").callStatus,
            },
            dependencies,
          );
          return c.json({ logistics });
        },
      )

      .patch(
        "/events/:eventId/participants/:registrationId/note",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Set the staff-only note on a participant",
          description:
            "Requires `accommodation:admin`, `accommodation:rooms` or " +
            "`accommodation:arrivals`. Free text up to 2000 characters (e.g. rooming " +
            "requests); `null` or blank clears it. Never shown to the participant.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("State", "logistics", participantLogisticsSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireAnyScope(...STAFF_DESKS),
        validateJson(setStaffNoteBodySchema, "Невалидна бележка"),
        async (c) => {
          const logistics = await setStaffNoteFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              note: c.req.valid("json").note,
            },
            dependencies,
          );
          return c.json({ logistics });
        },
      )

      .patch(
        "/events/:eventId/participants/:registrationId/payment",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Record how a fee was settled",
          description:
            "Requires any `accommodation:*` permission or `logistics:admin` / " +
            "`logistics:boarding` — the coach conductor records transport, the hotel " +
            "desk records accommodation. Omit a field to leave it alone; send null " +
            "to clear it.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("Payment", "payment", participantPaymentSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireAnyScope(
          "accommodation:admin",
          "accommodation:rooms",
          "accommodation:arrivals",
          "logistics:admin",
          "logistics:boarding",
        ),
        validateJson(setParticipantPaymentBodySchema, "Невалидни данни за плащане"),
        async (c) => {
          const payment = await setParticipantPaymentFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              input: c.req.valid("json"),
              actor: c.get("principal").subject,
            },
            dependencies,
          );
          return c.json({ payment });
        },
      )
  );
}
