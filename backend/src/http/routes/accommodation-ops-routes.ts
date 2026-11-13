import { assertEscortsPassengerFn } from "../../app/accommodation/escortFns";
import {
  listBoardingChangesFn,
  listRegistryChangesFn,
} from "../../app/shared/liveChangesFns";
import {
  RegistrySubstitutionAccessError,
  findSubstitutionNewcomerFn,
  substituteParticipantFn,
} from "../../app/accommodation/substituteParticipantFn";
import {
  applyCompletionFn,
  prepareCompletionFn,
  getRegistrationCompletionFn,
} from "../../app/accommodation/registrationCompletionFns";
import { syncParticipantCodeFn } from "../../app/participant/syncParticipantCodeFn";
import { createParticipantByStaffFn } from "../../app/registration/createParticipantByStaffFn";
import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import {
  issueBadgeFn,
  setArrivalStatusFn,
  setAttendanceIntentFn,
  setBoardingFn,
  markNotBoardedManyFn,
  setCallStatusFn,
  setCoachNotComingFn,
  setLogisticsCallStatusFn,
  setParticipantPaymentFn,
  setStaffNoteFn,
} from "../../app/accommodation/logisticsFns";
import { setTravelGroupNoteFn } from "../../app/accommodation/travelGroupFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  substituteParticipantBodySchema,
  substituteParticipantResponseSchema,
} from "../openapi/schemas";
import {
  boardingChangesSchema,
  registryChangesSchema,
  deskParticipantBodySchema,
  liveChangesQuerySchema,
  issueBadgeBodySchema,
  lookupAccountBodySchema,
  registrationCompletionSchema,
  registrationCompletionViewSchema,
  registrationResponseSchema,
  toRegistrationResponse,
  participantLogisticsSchema,
  participantPaymentSchema,
  setArrivalStatusBodySchema,
  setAttendanceIntentBodySchema,
  setBoardingBodySchema,
  markNotBoardedManyBodySchema,
  setCallStatusBodySchema,
  setCoachNotComingBodySchema,
  setParticipantPaymentBodySchema,
  TRANSPORT_DESK_PERMISSIONS,
  setStaffNoteBodySchema,
  substitutionLookupBodySchema,
  substitutionLookupSchema,
  travelGroupSchema,
  type Principal,
} from "../../core";
import { requireAnyScope, requireScopes } from "../middleware/auth-middleware";
import { z } from "zod";
import {
  bearer,
  envelope,
  errors,
  jsonResponse,
  pathParam,
  Tags,
  validateJson,
  validateQuery,
} from "../openapi/helpers";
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
  // The desks that work the participant list itself (legacy admin / hotel /
  // registrar): attendance intent, call status and the staff note.
  const STAFF_DESKS = [
    "accommodation:admin",
    "accommodation:rooms",
    "accommodation:arrivals",
  ] as const;
  // Who registers a participant on the spot (Добави участник): not the
  // Registry desk, which only substitutes.
  const ADD_PARTICIPANT = [
    "events:admin",
    "accommodation:admin",
    "accommodation:rooms",
  ] as const;
  // Who substitutes (ADR 0011); at the Registry only those who mark arrivals.
  const REGISTRY = [
    "accommodation:arrivals",
    "accommodation:admin",
    "events:admin",
  ] as const;
  const SUBSTITUTE = ["logistics:boarding", "logistics:admin", ...REGISTRY] as const;
  const SUBSTITUTE_LIST = SUBSTITUTE.map((scope) => `\`${scope}\``).join(", ");
  /** An escort substitutes and completes only on the coach they escort. */
  const assertOnEscortedCoach = async (
    target: { eventId: string; registrationId: string },
    principal: Principal,
  ) => {
    const escortOnly =
      principal.scopes.includes("logistics:boarding") &&
      !principal.scopes.some(
        (s) =>
          s === "logistics:admin" ||
          s.startsWith("accommodation:") ||
          s.startsWith("events:"),
      );
    if (escortOnly) {
      await assertEscortsPassengerFn({ ...target, principal }, dependencies);
    }
  };

  return (
    new Hono<AppEnv>()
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

      .get(
        "/events/:eventId/registry/changes",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Registry changes since the last poll",
          description:
            "What the Registry polls instead of reloading the participant list: per participant only `active`, `busId`, `willAttend`, `boardedAt`, `arrivedAt`, the staff `note`, the answers given at registration (`payment`), `incomplete` („Недовършена регистрация“) and `additionalCategories`, for the rows changed (registration, participation, presence or coach) since `since` (with a 10 s overlap; every row without `since`). `cursor` is the next `since`. `travelGroupsVersion` is a fingerprint of who is in which travel group and of each group's name and note: when it differs from the previous poll's, reload the list. Requires `accommodation:arrivals` or `accommodation:admin`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: jsonResponse("Changes", registryChangesSchema),
            400: errors[400]("Invalid query"),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireAnyScope("accommodation:arrivals", "accommodation:admin"),
        validateQuery(liveChangesQuerySchema, "Невалидни параметри"),
        async (c) => {
          const { since } = c.req.valid("query");
          return c.json(
            await listRegistryChangesFn(
              {
                eventId: c.req.param("eventId"),
                since: since ? new Date(since) : undefined,
                now: new Date(),
              },
              dependencies,
            ),
          );
        },
      )

      // --- Bus -------------------------------------------------------------
      .get(
        "/events/:eventId/boarding/changes",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Boarding changes since the last poll",
          description:
            "What the boarding desk polls instead of reloading the participant list: per passenger only `active`, `busId`, `boardedAt`, `willAttend`, `logisticsCallStatus`, `transportStatus`, the answers given at registration (`payment`) and `incomplete` („Недовършена регистрация“), for the rows changed (registration, boarding and the rest of the participant's state, payment or coach) since `since` (with a 10 s overlap; every row without `since`). `cursor` is the next `since`. `travelGroupsVersion` is a fingerprint of who is in which travel group and of each group's name and note: when it differs from the previous poll's, reload the list. An escort without `logistics:admin` gets only the passengers of the coach they escort. Requires `logistics:boarding` or `logistics:admin`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: jsonResponse("Changes", boardingChangesSchema),
            400: errors[400]("Invalid query"),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireAnyScope("logistics:boarding", "logistics:admin"),
        validateQuery(liveChangesQuerySchema, "Невалидни параметри"),
        async (c) => {
          const { since } = c.req.valid("query");
          return c.json(
            await listBoardingChangesFn(
              {
                eventId: c.req.param("eventId"),
                since: since ? new Date(since) : undefined,
                now: new Date(),
                principal: c.get("principal"),
              },
              dependencies,
            ),
          );
        },
      )
      .post(
        "/events/:eventId/participants/:registrationId/boarding",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Mark a participant aboard (or correct a mis-scan)",
          description:
            "Requires `logistics:admin`, or `logistics:boarding` for a passenger of the coach the caller escorts (403 otherwise). Only touches the boarding stamp, so " +
            "it can't clobber an arrival recorded at the desk. Marking aboard someone marked „Няма да дойде“ is refused (409): " +
            "`…/not-coming` undoes the mark and boards them at once.",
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
            409: errors[409]("Marked „Няма да дойде“"),
          },
        }),
        requireAnyScope("logistics:boarding", "logistics:admin"),
        validateJson(setBoardingBodySchema, "Невалидна промяна на качване"),
        async (c) => {
          await assertEscortsPassengerFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              principal: c.get("principal"),
            },
            dependencies,
          );
          const logistics = await dependencies.unitOfWork.run(
            (scope) =>
              setBoardingFn(
                {
                  eventId: c.req.param("eventId"),
                  registrationId: c.req.param("registrationId"),
                  boarded: c.req.valid("json").boarded,
                  actor: c.get("principal").subject,
                  at: new Date(),
                },
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          return c.json({ logistics });
        },
      )
      .patch(
        "/events/:eventId/participants/:registrationId/logistics-call-status",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Record whether the coach has reached a passenger by phone",
          description:
            "Logistics' own call status („Обаждане“ on the boarding screen), independent of the desks' " +
            "`…/call-status`. Requires `logistics:admin`, or `logistics:boarding` for a passenger of the " +
            "coach the caller escorts (403 otherwise). Send the target state (`not_called` / `call_again` / " +
            "`called`); the server never cycles it. Refused while the participant is marked „Няма да дойде“ (409).",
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
            409: errors[409]("Marked „Няма да дойде“"),
          },
        }),
        requireAnyScope("logistics:boarding", "logistics:admin"),
        validateJson(setCallStatusBodySchema, "Невалиден статус на обаждане"),
        async (c) => {
          const target = {
            eventId: c.req.param("eventId"),
            registrationId: c.req.param("registrationId"),
          };
          await assertEscortsPassengerFn(
            { ...target, principal: c.get("principal") },
            dependencies,
          );
          const logistics = await dependencies.unitOfWork.run(
            (scope) =>
              setLogisticsCallStatusFn(
                { ...target, callStatus: c.req.valid("json").callStatus },
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          return c.json({ logistics });
        },
      )
      .post(
        "/events/:eventId/participants/:registrationId/not-coming",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Mark a passenger „Няма да дойде“, or undo it",
          description:
            "The same fact the desks' `…/attendance-intent` and the Registry's `not_coming` set — never a " +
            "registration cancellation. Requires `logistics:admin`, or `logistics:boarding` for a passenger " +
            "of the coach the caller escorts (403 otherwise). `{ notComing: true }` is only for someone not " +
            "marked aboard (409 otherwise) and also records Logistics' call as `called`. " +
            "`{ notComing: false, board }` undoes it; with `board: true` it marks them aboard at once.",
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
            409: errors[409]("Marked aboard"),
          },
        }),
        requireAnyScope("logistics:boarding", "logistics:admin"),
        validateJson(setCoachNotComingBodySchema, "Невалидна промяна"),
        async (c) => {
          const target = {
            eventId: c.req.param("eventId"),
            registrationId: c.req.param("registrationId"),
          };
          await assertEscortsPassengerFn(
            { ...target, principal: c.get("principal") },
            dependencies,
          );
          const logistics = await dependencies.unitOfWork.run(
            (scope) =>
              setCoachNotComingFn(
                {
                  ...target,
                  input: c.req.valid("json"),
                  actor: c.get("principal").subject,
                  at: new Date(),
                },
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          return c.json({ logistics });
        },
      )
      .post(
        "/events/:eventId/boarding/not-boarded",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Mark a selection not aboard, as one change",
          description:
            "Requires `logistics:admin` (`Разпределение`). Only this way: boarding is " +
            "marked one by one. All or nothing: a registration " +
            "outside the event fails the whole change (404). One entry in the change " +
            "history names every participant. Only touches the boarding stamps.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("States", "logistics", z.array(participantLogisticsSchema)),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
          },
        }),
        requireScopes("logistics:admin"),
        validateJson(markNotBoardedManyBodySchema, "Невалидна промяна на качване"),
        async (c) => {
          const body = c.req.valid("json");
          const logistics = await dependencies.unitOfWork.run((scope) =>
            markNotBoardedManyFn(
              {
                eventId: c.req.param("eventId"),
                registrationIds: body.registrationIds,
                actor: c.get("principal").subject,
                at: new Date(),
              },
              scope,
            ),
          );
          return c.json({ logistics });
        },
      )

      .post(
        "/events/:eventId/substitution/lookup",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Find the account that takes a place, by an exact value",
          description:
            `Requires any of ${SUBSTITUTE_LIST}. Read-only: one exact e-mail, phone, ` +
            "5-digit participant code or Logto ID, never a part of one (ADR 0011). " +
            "Not written to the change history.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: jsonResponse("Lookup result", substitutionLookupSchema),
            400: errors[400]("Invalid e-mail or phone"),
            401: errors[401](),
            403: errors[403](),
            409: errors[409]("E-mail and phone belong to different accounts"),
          },
        }),
        requireAnyScope(...SUBSTITUTE),
        validateJson(substitutionLookupBodySchema, "Невалидно търсене"),
        async (c) =>
          c.json(
            await findSubstitutionNewcomerFn(
              { eventId: c.req.param("eventId"), query: c.req.valid("json").query },
              dependencies,
            ),
          ),
      )

      .post(
        "/events/:eventId/participants/:registrationId/substitute",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Substitute a participant on the coach or at the Registry",
          description:
            `Requires any of ${SUBSTITUTE_LIST}; \`at: "registry"\` only ` +
            "`accommodation:arrivals`, `accommodation:admin` or `events:admin`. The newcomer " +
            "is a found account (`subject`) or a new one (e-mail, phone, two names). The " +
            "source is cancelled with metadata and the newcomer registered with its " +
            "transport, payments and coach. On the coach they board and the rest waits for " +
            "the completion; at the Registry the completion comes along and they arrive " +
            "(ADR 0011).",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Source registration id."),
          ],
          responses: {
            200: jsonResponse(
              "Substitution result",
              substituteParticipantResponseSchema,
            ),
            400: errors[400]("Invalid newcomer or completion, age limit or grade bracket"),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
            409: errors[409](
              "Source already boarded, cancelled, turned in or on another coach, or the new account's e-mail or phone is taken",
            ),
          },
        }),
        requireAnyScope(...SUBSTITUTE),
        validateJson(
          substituteParticipantBodySchema,
          "Невалидни данни за замяна на участник",
        ),
        async (c) => {
          const body = c.req.valid("json");
          const principal = c.get("principal");
          if (
            body.at === "registry" &&
            !REGISTRY.some((scope) => principal.scopes.includes(scope))
          ) {
            throw new RegistrySubstitutionAccessError();
          }
          await assertOnEscortedCoach(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
            },
            principal,
          );
          const result = await substituteParticipantFn(
            {
              eventId: c.req.param("eventId"),
              sourceRegistrationId: c.req.param("registrationId"),
              actorSubject: principal.subject,
              at: body.at,
              expectedBusId: body.expectedBusId,
              newcomer: body.newcomer,
              completion: body.completion,
              confirmBoarded: body.confirmBoarded,
            },
            dependencies,
          );
          return c.json(result);
        },
      )

      .get(
        "/events/:eventId/participants/:registrationId/completion",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "What completing a student's registration starts from",
          description:
            `Requires any of ${SUBSTITUTE_LIST}; an escort only for their coach. ` +
            "The profile's three names, birthdate and gender (null where the form must ask) " +
            "and the registration's own fields.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: jsonResponse("Completion view", registrationCompletionViewSchema),
            400: errors[400]("Not a student"),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
            409: errors[409]("Cancelled registration"),
          },
        }),
        requireAnyScope(...SUBSTITUTE),
        async (c) => {
          const target = {
            eventId: c.req.param("eventId"),
            registrationId: c.req.param("registrationId"),
          };
          await assertOnEscortedCoach(target, c.get("principal"));
          return c.json(await getRegistrationCompletionFn(target, dependencies));
        },
      )

      .put(
        "/events/:eventId/participants/:registrationId/completion",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Complete a student's registration",
          description:
            `Requires any of ${SUBSTITUTE_LIST}; an escort only for their coach. ` +
            "Profile fields go to Logto only where the profile has none; the category, " +
            "grade, T-shirt, diet, parent and companion to the registration (ADR 0011).",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("Completed registration", "registration", registrationResponseSchema),
            400: errors[400]("Invalid completion, age limit or grade bracket"),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration"),
            409: errors[409]("Cancelled registration"),
          },
        }),
        requireAnyScope(...SUBSTITUTE),
        validateJson(registrationCompletionSchema, "Невалидни данни за регистрацията"),
        async (c) => {
          const target = {
            eventId: c.req.param("eventId"),
            registrationId: c.req.param("registrationId"),
          };
          await assertOnEscortedCoach(target, c.get("principal"));
          // Validation and the profile write are external and stay outside
          // the transaction; only the two database writes commit together.
          const prepared = await prepareCompletionFn(
            { ...target, completion: c.req.valid("json") },
            dependencies,
          );
          const registration = await dependencies.unitOfWork.run((scope) =>
            applyCompletionFn(prepared, scope),
          );
          return c.json({ registration: toRegistrationResponse(registration) });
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
        "/events/:eventId/travel-groups/:travelGroupId/note",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Set the staff-only note on a travel group",
          description:
            "Requires `accommodation:admin`, `accommodation:rooms` or " +
            "`accommodation:arrivals`. Free text up to 2000 characters, shown " +
            "on the group at the Registry; `null` or blank clears it. Never " +
            "shown to participants.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("travelGroupId", "Travel group id."),
          ],
          responses: {
            200: envelope("The group", "travelGroup", travelGroupSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Travel group"),
          },
        }),
        requireAnyScope(...STAFF_DESKS),
        validateJson(setStaffNoteBodySchema, "Невалидна бележка"),
        async (c) => {
          const travelGroup = await setTravelGroupNoteFn(
            {
              eventId: c.req.param("eventId"),
              travelGroupId: c.req.param("travelGroupId"),
              note: c.req.valid("json").note,
            },
            dependencies,
          );
          return c.json({ travelGroup });
        },
      )

      .patch(
        "/events/:eventId/participants/:registrationId/payment",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Record how a fee was settled",
          description:
            "Two independent fields, each with its own permissions: " +
            "`accommodationStatus` needs `accommodation:admin|rooms|arrivals`; " +
            "`transportStatus` (one status, paid in advance or on the bus; the " +
            "last write wins) needs one of those desks, `logistics:admin` or " +
            "`logistics:boarding` (an escort only for their coach's " +
            "passengers). Sending a field outside the caller's set " +
            "refuses the whole request (403). For a caller without a desk " +
            "permission, `transportStatus` is refused while the participant is " +
            "marked „Няма да дойде“ (409). Omit a field to leave it alone; send " +
            "null to clear it.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            200: envelope("Payment", "payment", participantPaymentSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403]("Missing permission, or a payment field outside it"),
            404: errors[404]("Registration"),
            409: errors[409]("Marked „Няма да дойде“"),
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
          // A desk records transport for anyone; logistics only on their coach.
          const atDesk = TRANSPORT_DESK_PERMISSIONS.some((p) =>
            c.get("principal").scopes.includes(p),
          );
          if (c.req.valid("json").transportStatus !== undefined && !atDesk) {
            await assertEscortsPassengerFn(
              {
                eventId: c.req.param("eventId"),
                registrationId: c.req.param("registrationId"),
                principal: c.get("principal"),
              },
              dependencies,
            );
          }
          const payment = await dependencies.unitOfWork.run(
            (scope) =>
              setParticipantPaymentFn(
                {
                  eventId: c.req.param("eventId"),
                  registrationId: c.req.param("registrationId"),
                  input: c.req.valid("json"),
                  actor: c.get("principal").subject,
                  scopes: c.get("principal").scopes,
                },
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          return c.json({ payment });
        },
      )

      // --- Desk registration -------------------------------------------------
      .post(
        "/events/:eventId/participants/lookup",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Look up a sign-in account by exact e-mail or phone",
          description:
            "Requires `events:admin` or `accommodation:admin|rooms`. Read-only: " +
            "finds the account a participant created at a desk would reuse, so the form " +
            "can show their profile. Not written to the change history.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: jsonResponse("Lookup result", accountLookupSchema),
            400: errors[400]("Invalid e-mail or phone"),
            401: errors[401](),
            403: errors[403](),
            409: errors[409]("E-mail and phone belong to different accounts"),
          },
        }),
        requireAnyScope(...ADD_PARTICIPANT),
        validateJson(lookupAccountBodySchema, "Невалидни данни за търсене"),
        async (c) => {
          const body = c.req.valid("json");
          const match =
            await dependencies.participantDirectory.lookupByExactIdentifier({
              email: body.email,
              phone: body.phone,
            });
          if (!match) return c.json({ found: false as const });
          return c.json({
            found: true as const,
            subject: match.id,
            profile: {
              givenName: match.givenName,
              middleName: match.middleName,
              familyName: match.familyName,
              birthdate: match.birthdate,
              gender: match.gender,
              email: match.email,
              phone: match.phone,
            },
          });
        },
      )

      .post(
        "/events/:eventId/participants",
        describeRoute({
          tags: [Tags.accommodationOps],
          summary: "Register a participant at a desk (Добави участник)",
          description:
            "Requires `events:admin` or `accommodation:admin|rooms`. An existing " +
            "account is found by exact e-mail or phone, otherwise one is created in Logto; " +
            "the registration starts confirmed. `markArrived` needs " +
            "`accommodation:admin`, and each payment field its " +
            "own permission (403 otherwise). Staff can't change phone or e-mail afterwards.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            201: jsonResponse("Created registration", staffCreatedParticipantSchema),
            400: errors[400]("Invalid data or a role rule is broken"),
            401: errors[401](),
            403: errors[403]("Missing permission, arrival or a payment field outside it"),
            404: errors[404]("Event"),
            409: errors[409]("Already registered, or cancelled by the organizers"),
          },
        }),
        requireAnyScope(...ADD_PARTICIPANT),
        validateJson(deskParticipantBodySchema, "Невалидни данни за участник"),
        async (c) => {
          const result = await createParticipantByStaffFn(
            {
              eventId: c.req.param("eventId"),
              actor: c.get("principal").subject,
              scopes: c.get("principal").scopes,
              body: c.req.valid("json"),
            },
            dependencies,
          );
          await syncParticipantCodeFn(
            { subject: result.registration.logtoSubject, code: result.registration.code },
            dependencies,
          );
          return c.json(
            {
              ...result,
              registration: toRegistrationResponse(result.registration),
            },
            201,
          );
        },
      )
  );
}

/** What the desk form needs from a looked-up account. */
const accountLookupSchema = z.union([
  z.object({ found: z.literal(false) }),
  z.object({
    found: z.literal(true),
    subject: z.string(),
    profile: z.object({
      givenName: z.string().nullable(),
      middleName: z.string().nullable(),
      familyName: z.string().nullable(),
      birthdate: z.string().nullable(),
      gender: z.string().nullable(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
    }),
  }),
]);

const staffCreatedParticipantSchema = z.object({
  registration: registrationResponseSchema,
  accountCreated: z.boolean(),
});
