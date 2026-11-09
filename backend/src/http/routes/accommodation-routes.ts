import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { hotelBoardResponse, travelGroupsResponse } from "../registration-wire";
import {
  addEventHotelFn,
  createBusFn,
  createHotelFn,
  deleteBusFn,
  listBusesFn,
  listEventHotelsFn,
  listHotelsFn,
  removeEventHotelFn,
  updateBusFn,
  updateEventHotelFn,
  updateHotelFn,
} from "../../app/accommodation/inventoryFns";
import { copyEventHotelsFn } from "../../app/accommodation/copyEventHotelsFn";
import { personNameMap } from "../../app/shared/personNames";
import {
  findEscortedBusFn,
  isEscortOnly,
  setBusEscortsFn,
} from "../../app/accommodation/escortFns";
import {
  assignBusFn,
  assignBusManyFn,
  commitPlacementRunFn,
  discardPlacementRunFn,
  listPlacementRunsFn,
  moveGroupPlacementFn,
  previewPlacementFn,
  startPlacementRunFn,
  unplaceGroupFn,
} from "../../app/accommodation/placementFns";
import {
  assignTravelGroupFn,
  listHotelGroupsFn,
  listTravelGroupsFn,
  splitTravelGroupFn,
} from "../../app/accommodation/travelGroupFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  assignBusBodySchema,
  assignBusManyBodySchema,
  assignTravelGroupBodySchema,
  busSchema,
  createBusBodySchema,
  createEventHotelBodySchema,
  createHotelInputSchema,
  eventHotelSchema,
  groupPlacementSchema,
  hotelSchema,
  moveGroupPlacementBodySchema,
  placementDiffSchema,
  placementRunSchema,
  setBusEscortsBodySchema,
  splitTravelGroupBodySchema,
  startPlacementRunBodySchema,
  travelGroupSchema,
  updateBusSchema,
  updateEventHotelSchema,
  updateHotelSchema,
} from "../../core";
import { requireAnyScope, requireScopes } from "../middleware/auth-middleware";
import {
  bearer,
  envelope,
  errors,
  noContent,
  pathParam,
  Tags,
  validateJson,
} from "../openapi/helpers";
import {
  copyEventHotelsResultSchema,
  hotelGroupsViewSchema,
  travelGroupWithMembersSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";

/**
 * Admin surface for accommodation & logistics: hotel/room/coach inventory, travel
 * groups, and the placement run lifecycle. Each route names its permissions.
 *
 * The placement flow is deliberately two-step — `POST …/placement-runs` computes
 * and stores a proposal without touching anything, and `…/commit` applies it — so
 * a re-run can never silently reshuffle a half-organised event. See
 * docs/accommodation-phase0.md.
 */
/** A coach as the list shows it: with its escorts named (`GET …/buses`). */
const busListItemSchema = busSchema.extend({
  escorts: z.array(
    z.object({ subject: z.string(), name: z.string().nullable() }),
  ),
});

export function accommodationRoutes(dependencies: ServerDependencies) {
  return (
    new Hono<AppEnv>()
      // --- Hotel catalog ---------------------------------------------------
      .get(
        "/hotels",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "List the hotel catalog",
          description: "Requires `system:admin` or `accommodation:admin`.",
          security: bearer,
          responses: {
            200: envelope("Hotels", "hotels", z.array(hotelSchema)),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireAnyScope("system:admin", "accommodation:admin"),
        async (c) => c.json({ hotels: await listHotelsFn(dependencies) }),
      )

      .post(
        "/hotels",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Add a hotel to the catalog",
          description: "Requires `system:admin`.",
          security: bearer,
          responses: {
            201: envelope("Created hotel", "hotel", hotelSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            409: errors[409]("A hotel with that name already exists"),
          },
        }),
        requireScopes("system:admin"),
        validateJson(createHotelInputSchema, "Невалидни данни за хотел"),
        async (c) => {
          const hotel = await createHotelFn(c.req.valid("json"), dependencies);
          return c.json({ hotel }, 201);
        },
      )

      .patch(
        "/hotels/:hotelId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Update a catalog hotel",
          description: "Requires `system:admin`.",
          security: bearer,
          parameters: [pathParam("hotelId", "Hotel id.")],
          responses: {
            200: envelope("Updated hotel", "hotel", hotelSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Hotel"),
            409: errors[409]("A hotel with that name already exists"),
          },
        }),
        requireScopes("system:admin"),
        validateJson(updateHotelSchema, "Невалидни данни за промяна"),
        async (c) => {
          const hotel = await updateHotelFn(
            { id: c.req.param("hotelId"), input: c.req.valid("json") },
            dependencies,
          );
          return c.json({ hotel });
        },
      )

      // --- Per-event hotels ------------------------------------------------
      .get(
        "/events/:eventId/hotels",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "List an event's hotels and their capacity",
          description: "Requires `accommodation:admin`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Event hotels", "eventHotels", z.array(eventHotelSchema)),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("accommodation:admin"),
        async (c) =>
          c.json({
            eventHotels: await listEventHotelsFn(
              { eventId: c.req.param("eventId") },
              dependencies,
            ),
          }),
      )

      .post(
        "/events/:eventId/hotels",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Add a hotel to an event, with its allotment",
          description:
            "Requires `accommodation:admin`. A null capacity means unbounded.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            201: envelope("Added hotel", "eventHotel", eventHotelSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Hotel"),
            409: errors[409]("Hotel is already part of this event"),
          },
        }),
        requireScopes("accommodation:admin"),
        validateJson(createEventHotelBodySchema, "Невалидни данни за хотел в състезанието"),
        async (c) => {
          const eventHotel = await addEventHotelFn(
            { eventId: c.req.param("eventId"), input: c.req.valid("json") },
            dependencies,
          );
          return c.json({ eventHotel }, 201);
        },
      )

      .patch(
        "/events/:eventId/hotels/:eventHotelId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Change a hotel's allotment or display order",
          description: "Requires `accommodation:admin`.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("eventHotelId", "Event-hotel id."),
          ],
          responses: {
            200: envelope("Updated", "eventHotel", eventHotelSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Event hotel"),
          },
        }),
        requireScopes("accommodation:admin"),
        validateJson(updateEventHotelSchema, "Невалидни данни за промяна"),
        async (c) => {
          const eventHotel = await updateEventHotelFn(
            {
              eventId: c.req.param("eventId"),
              eventHotelId: c.req.param("eventHotelId"),
              input: c.req.valid("json"),
            },
            dependencies,
          );
          return c.json({ eventHotel });
        },
      )

      .delete(
        "/events/:eventId/hotels/:eventHotelId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Remove a hotel from an event",
          description:
            "Requires `accommodation:admin`. Refused with 409 while groups " +
            "are still placed there — move them first so nobody is silently unplaced.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("eventHotelId", "Event-hotel id."),
          ],
          responses: {
            204: noContent,
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Event hotel"),
            409: errors[409]("Groups are placed or participants assigned to rooms in this hotel"),
          },
        }),
        requireScopes("accommodation:admin"),
        async (c) => {
          await removeEventHotelFn(
            {
              eventId: c.req.param("eventId"),
              eventHotelId: c.req.param("eventHotelId"),
            },
            dependencies,
          );
          return c.body(null, 204);
        },
      )

      .post(
        "/events/:eventId/hotels/copy-from/:sourceEventId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Copy hotels, capacities and rooms from another event",
          description:
            "Requires `accommodation:admin`. Adds each of the source " +
            "event's hotels (capacity, position) and its rooms to this event. " +
            "Only for an event with no hotels yet — otherwise 409. Placements, " +
            "occupants and payments are never copied.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Target event id."),
            pathParam("sourceEventId", "Event to copy from."),
          ],
          responses: {
            200: envelope("Copy summary", "copied", copyEventHotelsResultSchema),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Event"),
            409: errors[409]("This event already has hotels"),
          },
        }),
        requireScopes("accommodation:admin"),
        async (c) => {
          // Hotels and their rooms land together or not at all; serializable
          // so two concurrent copies can't both pass the "no hotels yet" check.
          const copied = await dependencies.unitOfWork.run(
            (scope) =>
              copyEventHotelsFn(
                {
                  sourceEventId: c.req.param("sourceEventId"),
                  targetEventId: c.req.param("eventId"),
                },
                scope,
              ),
            { isolationLevel: "serializable" },
          );
          return c.json({ copied });
        },
      )

      // --- Coaches ---------------------------------------------------------
      .get(
        "/events/:eventId/buses",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "List an event's coaches",
          description:
            "Requires `logistics:admin` (every coach) or `logistics:boarding` " +
            "(only the coach the caller escorts; none without one). Each coach " +
            "names its escorts, also those no longer on the event's team.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Buses", "buses", z.array(busListItemSchema)),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireAnyScope("logistics:admin", "logistics:boarding"),
        async (c) => {
          const eventId = c.req.param("eventId");
          const principal = c.get("principal");
          const buses = isEscortOnly(principal)
            ? [
                await findEscortedBusFn(
                  { eventId, subject: principal.subject },
                  dependencies,
                ),
              ].filter((bus) => bus !== null)
            : await listBusesFn({ eventId }, dependencies);
          const names = await personNameMap(
            dependencies.participantDirectory,
            buses.flatMap((bus) => bus.escortSubjects),
          );
          return c.json({
            buses: buses.map((bus) => ({
              ...bus,
              escorts: bus.escortSubjects.map((subject) => ({
                subject,
                name: names.get(subject) ?? null,
              })),
            })),
          });
        },
      )

      .put(
        "/events/:eventId/buses/:busId/escorts",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Set a coach's escorts",
          description:
            "Requires `logistics:admin`. Replaces the coach's escorts (Logto " +
            "subjects). A new escort must be on the event's team (400); the " +
            "coach's current escorts may stay. An account escorts at most one " +
            "coach per event: naming one who escorts another coach is refused " +
            "with 409. Escorts without the role whose only permission is " +
            "`logistics:boarding` (Придружител автобус) get it in Logto when " +
            "`grantRole` is true, before the coach is saved; otherwise 409.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("busId", "Bus id."),
          ],
          responses: {
            200: envelope("Updated bus", "bus", busSchema),
            400: errors[400]("Invalid body, or a new escort is not on the team"),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Bus"),
            409: errors[409](
              "An escort already escorts another coach, or lacks the escort's role and `grantRole` is not set",
            ),
          },
        }),
        requireScopes("logistics:admin"),
        validateJson(setBusEscortsBodySchema, "Невалидни придружители"),
        async (c) => {
          const bus = await dependencies.unitOfWork.run(
            (scope) =>
              setBusEscortsFn(
                {
                  eventId: c.req.param("eventId"),
                  busId: c.req.param("busId"),
                  subjects: c.req.valid("json").subjects,
                  grantRole: c.req.valid("json").grantRole,
                },
                {
                  ...scope,
                  participantDirectory: dependencies.participantDirectory,
                },
              ),
            { isolationLevel: "serializable" },
          );
          return c.json({ bus });
        },
      )


      .post(
        "/events/:eventId/buses",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Add a coach to an event",
          description: "Requires `logistics:admin`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            201: envelope("Created bus", "bus", busSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            409: errors[409]("A coach with that name already exists"),
          },
        }),
        requireScopes("logistics:admin"),
        validateJson(createBusBodySchema, "Невалидни данни за автобус"),
        async (c) => {
          const bus = await createBusFn(
            { eventId: c.req.param("eventId"), input: c.req.valid("json") },
            dependencies,
          );
          return c.json({ bus }, 201);
        },
      )

      .patch(
        "/events/:eventId/buses/:busId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Update a coach",
          description: "Requires `logistics:admin`.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("busId", "Bus id."),
          ],
          responses: {
            200: envelope("Updated bus", "bus", busSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Bus"),
          },
        }),
        requireScopes("logistics:admin"),
        validateJson(updateBusSchema, "Невалидни данни за промяна"),
        async (c) => {
          const bus = await updateBusFn(
            {
              eventId: c.req.param("eventId"),
              busId: c.req.param("busId"),
              input: c.req.valid("json"),
            },
            dependencies,
          );
          return c.json({ bus });
        },
      )

      .delete(
        "/events/:eventId/buses/:busId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Delete a coach",
          description:
            "Requires `logistics:admin`. Refused with 409 while " +
            "passengers are still assigned.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("busId", "Bus id."),
          ],
          responses: {
            204: noContent,
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Bus"),
            409: errors[409]("Passengers are still assigned to this coach"),
          },
        }),
        requireScopes("logistics:admin"),
        async (c) => {
          await deleteBusFn(
            { eventId: c.req.param("eventId"), busId: c.req.param("busId") },
            dependencies,
          );
          return c.body(null, 204);
        },
      )

      .patch(
        "/events/:eventId/participants/:registrationId/bus",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Put a participant on a coach by hand (or take them off)",
          description:
            "Requires `logistics:admin`. Recorded as a manual, pinned " +
            "assignment so the next incremental run honours it. Send `busId: null` " +
            "to release the seat.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            204: noContent,
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration or bus"),
          },
        }),
        requireScopes("logistics:admin"),
        validateJson(assignBusBodySchema, "Невалидно разпределение по автобус"),
        async (c) => {
          const body = c.req.valid("json");
          await assignBusFn(
            {
              eventId: c.req.param("eventId"),
              registrationId: c.req.param("registrationId"),
              busId: body.busId,
              pinned: body.pinned,
            },
            dependencies,
          );
          return c.body(null, 204);
        },
      )
      .patch(
        "/events/:eventId/bus-assignments",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Put a selection on a coach by hand (or take it off), as one change",
          description:
            "Requires `logistics:admin` (`Разпределение`). As " +
            "`PATCH …/participants/:registrationId/bus`, for every registration listed. " +
            "All or nothing: a registration outside the event, or a coach of another, " +
            "fails the whole change (404). One entry in the change history names every " +
            "participant.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            204: noContent,
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration or bus"),
          },
        }),
        requireScopes("logistics:admin"),
        validateJson(assignBusManyBodySchema, "Невалидно разпределение по автобус"),
        async (c) => {
          const body = c.req.valid("json");
          await dependencies.unitOfWork.run((scope) =>
            assignBusManyFn(
              {
                eventId: c.req.param("eventId"),
                registrationIds: body.registrationIds,
                busId: body.busId,
                pinned: body.pinned,
              },
              scope,
            ),
          );
          return c.body(null, 204);
        },
      )

      // --- Travel groups ---------------------------------------------------
      .get(
        "/events/:eventId/travel-groups",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "List travel groups with their members",
          description:
            "Requires `accommodation:admin`. Group rows are synced from " +
            "the event's registrations on read, so late registrations always appear. " +
            "Membership is derived from each registration's school (with overrides).",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope(
              "Travel groups",
              "travelGroups",
              z.array(travelGroupWithMembersSchema),
            ),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("accommodation:admin"),
        async (c) =>
          c.json({
            travelGroups: travelGroupsResponse(
              await listTravelGroupsFn(
                { eventId: c.req.param("eventId") },
                dependencies,
              ),
            ),
          }),
      )

      .patch(
        "/events/:eventId/participants/:registrationId/travel-group",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Move a participant into a specific travel group",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Send `travelGroupId: null` to " +
            "drop the override and fall back to the derived (school-based) group. " +
            "A room outside the new group's hotel is released, and a subgroup " +
            "left empty is deleted.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("registrationId", "Registration id."),
          ],
          responses: {
            204: noContent,
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Registration or travel group"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        validateJson(assignTravelGroupBodySchema, "Невалидно разпределение на група"),
        async (c) => {
          // Multi-write: the override and any room it invalidates.
          await dependencies.unitOfWork.run((scope) =>
            assignTravelGroupFn(
              {
                eventId: c.req.param("eventId"),
                registrationId: c.req.param("registrationId"),
                travelGroupId: c.req.valid("json").travelGroupId,
                assignedBy: c.get("principal").subject,
              },
              scope,
            ),
          );
          return c.body(null, 204);
        },
      )

      .post(
        "/events/:eventId/travel-groups/:travelGroupId/split",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Split members off a travel group into a subgroup",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Creates a subgroup named " +
            "after the source (`<name> (2)`, `(3)`, …) and moves the given members " +
            "into it. It is placed in the source group's hotel unless " +
            "`eventHotelId` is given (`null` = no hotel); members lose a room " +
            "outside that hotel. A subgroup is deleted once it is empty; people " +
            "who register later join the school's main group.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("travelGroupId", "Travel group to split."),
          ],
          responses: {
            201: envelope("The new subgroup", "travelGroup", travelGroupSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Travel group or hotel"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        validateJson(splitTravelGroupBodySchema, "Невалидно разделяне на група"),
        async (c) => {
          const body = c.req.valid("json");
          // Multi-write: the subgroup, its members' overrides, its placement
          // and the rooms it invalidates must land together.
          const travelGroup = await dependencies.unitOfWork.run((scope) =>
            splitTravelGroupFn(
              {
                eventId: c.req.param("eventId"),
                travelGroupId: c.req.param("travelGroupId"),
                registrationIds: body.registrationIds,
                eventHotelId: body.eventHotelId,
                assignedBy: c.get("principal").subject,
              },
              scope,
            ),
          );
          return c.json({ travelGroup }, 201);
        },
      )

      // --- The placement board + run lifecycle -----------------------------
      .get(
        "/events/:eventId/accommodation/board",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Hotels with their placed groups and rooms",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Backs the " +
            "'hotels & groups' board.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Board", "board", z.array(hotelGroupsViewSchema)),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        async (c) =>
          c.json({
            board: hotelBoardResponse(
              await listHotelGroupsFn(
                { eventId: c.req.param("eventId") },
                dependencies,
              ),
            ),
          }),
      )

      .post(
        "/events/:eventId/accommodation/placement-preview",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Compute a placement proposal without storing it",
          description:
            "Requires `accommodation:admin`. Writes nothing at all — not " +
            "even a run record. Use `placement-runs` when the proposal should be " +
            "reviewable and committable.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Proposal", "diff", placementDiffSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("accommodation:admin"),
        validateJson(startPlacementRunBodySchema, "Невалидни параметри за разпределение"),
        async (c) =>
          c.json({
            diff: await previewPlacementFn(
              {
                eventId: c.req.param("eventId"),
                params: c.req.valid("json"),
              },
              dependencies,
            ),
          }),
      )

      .get(
        "/events/:eventId/accommodation/placement-runs",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "List placement runs (newest first)",
          description: "Requires `accommodation:admin`.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            200: envelope("Runs", "runs", z.array(placementRunSchema)),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("accommodation:admin"),
        async (c) =>
          c.json({
            runs: await listPlacementRunsFn(
              { eventId: c.req.param("eventId") },
              dependencies,
            ),
          }),
      )

      .post(
        "/events/:eventId/accommodation/placement-runs",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Start a placement run (dry run)",
          description:
            "Requires `accommodation:admin`. Computes a proposal and stores " +
            "it as `proposed` — **no placements are written**. Review the diff, then " +
            "commit or discard it.",
          security: bearer,
          parameters: [pathParam("eventId", "Event id.")],
          responses: {
            201: envelope("Proposed run", "run", placementRunSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
          },
        }),
        requireScopes("accommodation:admin"),
        validateJson(startPlacementRunBodySchema, "Невалидни параметри за разпределение"),
        async (c) => {
          const run = await startPlacementRunFn(
            {
              eventId: c.req.param("eventId"),
              params: c.req.valid("json"),
              createdBy: c.get("principal").subject,
            },
            dependencies,
          );
          return c.json({ run }, 201);
        },
      )

      .post(
        "/events/:eventId/accommodation/placement-runs/:runId/commit",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Apply a proposed run",
          description:
            "Requires `accommodation:admin`. Applies the stored proposal " +
            "verbatim — what was reviewed is what is written — inside one " +
            "transaction. Room assignments invalidated by a hotel move are cleared.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("runId", "Placement run id."),
          ],
          responses: {
            200: envelope("Committed run", "run", placementRunSchema),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Placement run"),
            409: errors[409]("Run is no longer proposed"),
          },
        }),
        requireScopes("accommodation:admin"),
        async (c) => {
          // Multi-write: placements, coach seats and room deletions must land
          // together, or a half-applied proposal would leave the event
          // inconsistent with the run record.
          const { run } = await dependencies.unitOfWork.run((scope) =>
            commitPlacementRunFn(
              {
                eventId: c.req.param("eventId"),
                runId: c.req.param("runId"),
                committedAt: new Date(),
              },
              scope,
            ),
          );
          return c.json({ run });
        },
      )

      .post(
        "/events/:eventId/accommodation/placement-runs/:runId/discard",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Discard a proposed run",
          description:
            "Requires `accommodation:admin`. Leaves placements untouched.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("runId", "Placement run id."),
          ],
          responses: {
            200: envelope("Discarded run", "run", placementRunSchema),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Placement run"),
            409: errors[409]("Run is no longer proposed"),
          },
        }),
        requireScopes("accommodation:admin"),
        async (c) => {
          const run = await discardPlacementRunFn(
            {
              eventId: c.req.param("eventId"),
              runId: c.req.param("runId"),
            },
            dependencies,
          );
          return c.json({ run });
        },
      )

      .patch(
        "/events/:eventId/accommodation/placements/:travelGroupId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Move a group to another hotel by hand",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Recorded as manual and pinned " +
            "by default, so the next incremental run treats it as fixed input. The " +
            "group's room assignments in the old hotel are cleared.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("travelGroupId", "Travel group id."),
          ],
          responses: {
            200: envelope("Placement", "placement", groupPlacementSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Hotel is not part of this event"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        validateJson(moveGroupPlacementBodySchema, "Невалидно преместване"),
        async (c) => {
          const body = c.req.valid("json");
          // Read-then-write across two tables (rooms cleared + placement set).
          const placement = await dependencies.unitOfWork.run((scope) =>
            moveGroupPlacementFn(
              {
                eventId: c.req.param("eventId"),
                travelGroupId: c.req.param("travelGroupId"),
                eventHotelId: body.eventHotelId,
                pinned: body.pinned,
              },
              scope,
            ),
          );
          return c.json({ placement });
        },
      )

      .delete(
        "/events/:eventId/accommodation/placements/:travelGroupId",
        describeRoute({
          tags: [Tags.accommodation],
          summary: "Take a group out of its hotel",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Moves the group to the " +
            "board's `Без настаняване` column: the placement is removed and the " +
            "members' room assignments are cleared. Nothing is pinned, so a later " +
            "placement run may place the group again. No-op for an unplaced group.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("travelGroupId", "Travel group id."),
          ],
          responses: {
            204: noContent,
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Travel group"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        async (c) => {
          // Read-then-write across two tables (rooms cleared + placement removed).
          await dependencies.unitOfWork.run((scope) =>
            unplaceGroupFn(
              {
                eventId: c.req.param("eventId"),
                travelGroupId: c.req.param("travelGroupId"),
              },
              scope,
            ),
          );
          return c.body(null, 204);
        },
      )
  );
}
