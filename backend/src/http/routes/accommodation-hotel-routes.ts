import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { z } from "zod";
import { hotelBoardResponse } from "../registration-wire";
import {
  createRoomFn,
  deleteRoomFn,
  listRoomsFn,
  setRoomOccupantsFn,
  updateRoomFn,
} from "../../app/accommodation/inventoryFns";
import { listHotelGroupsFn } from "../../app/accommodation/travelGroupFns";
import type { ServerDependencies } from "../../bootstrap/create-server-dependencies";
import {
  createRoomBodySchema,
  roomSchema,
  setRoomOccupantsBodySchema,
  updateRoomSchema,
} from "../../core";
import { requireAnyScope } from "../middleware/auth-middleware";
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
  hotelGroupsViewSchema,
  roomOccupantsResultSchema,
} from "../openapi/schemas";
import type { AppEnv } from "../types";

/**
 * The hotel receptionist's surface: rooms and who sleeps in them.
 *
 * Scoped by **capability, not by row** — a hotel account may read and edit rooms
 * in any of the event's hotels, because access is deliberately not restricted per
 * hotel (docs/accommodation-phase0.md Q23/Q24). The hotel selector in the UI is a
 * filter, not a permission boundary.
 *
 * Room placement is manual by design: the algorithm assigns groups to hotels and
 * stops there.
 */
export function accommodationHotelRoutes(dependencies: ServerDependencies) {
  return (
    new Hono<AppEnv>()
      .get(
        "/events/:eventId/hotels/:eventHotelId/board",
        describeRoute({
          tags: [Tags.accommodationHotel],
          summary: "One hotel's groups and rooms",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. " +
            "Backs the per-hotel room manager.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("eventHotelId", "Event-hotel id."),
          ],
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
                {
                  eventId: c.req.param("eventId"),
                  eventHotelId: c.req.param("eventHotelId"),
                },
                dependencies,
              ),
            ),
          }),
      )

      .get(
        "/events/:eventId/hotels/:eventHotelId/rooms",
        describeRoute({
          tags: [Tags.accommodationHotel],
          summary: "List a hotel's rooms",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("eventHotelId", "Event-hotel id."),
          ],
          responses: {
            200: envelope("Rooms", "rooms", z.array(roomSchema)),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Hotel is not part of this event"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        async (c) =>
          c.json({
            rooms: await listRoomsFn(
              {
                eventId: c.req.param("eventId"),
                eventHotelId: c.req.param("eventHotelId"),
              },
              dependencies,
            ),
          }),
      )

      .post(
        "/events/:eventId/hotels/:eventHotelId/rooms",
        describeRoute({
          tags: [Tags.accommodationHotel],
          summary: "Create a room",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Labels are free text " +
            "because the real ones are ad-hoc ('210', '5//2', 'Къща 11-хол'); " +
            "capacity is optional and advisory.",
          security: bearer,
          parameters: [
            pathParam("eventId", "Event id."),
            pathParam("eventHotelId", "Event-hotel id."),
          ],
          responses: {
            201: envelope("Created room", "room", roomSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Hotel is not part of this event"),
            409: errors[409]("A room with that label already exists here"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        validateJson(createRoomBodySchema, "Невалидни данни за стая"),
        async (c) => {
          const room = await createRoomFn(
            {
              eventId: c.req.param("eventId"),
              eventHotelId: c.req.param("eventHotelId"),
              input: c.req.valid("json"),
            },
            dependencies,
          );
          return c.json({ room }, 201);
        },
      )

      .patch(
        "/rooms/:roomId",
        describeRoute({
          tags: [Tags.accommodationHotel],
          summary: "Rename a room or change its capacity",
          description: "Requires `accommodation:rooms` or `accommodation:admin`.",
          security: bearer,
          parameters: [pathParam("roomId", "Room id.")],
          responses: {
            200: envelope("Updated room", "room", roomSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Room"),
            409: errors[409]("A room with that label already exists here"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        validateJson(updateRoomSchema, "Невалидни данни за промяна"),
        async (c) => {
          const room = await updateRoomFn(
            { roomId: c.req.param("roomId"), input: c.req.valid("json") },
            dependencies,
          );
          return c.json({ room });
        },
      )

      .delete(
        "/rooms/:roomId",
        describeRoute({
          tags: [Tags.accommodationHotel],
          summary: "Delete a room",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Refused with 409 while occupants " +
            "are still assigned — move them first so nobody is silently unroomed.",
          security: bearer,
          parameters: [pathParam("roomId", "Room id.")],
          responses: {
            204: noContent,
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Room"),
            409: errors[409]("Occupants are still assigned to this room"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        async (c) => {
          await deleteRoomFn({ roomId: c.req.param("roomId") }, dependencies);
          return c.body(null, 204);
        },
      )

      .put(
        "/rooms/:roomId/occupants",
        describeRoute({
          tags: [Tags.accommodationHotel],
          summary: "Set a room's occupants (replaces the list)",
          description:
            "Requires `accommodation:rooms` or `accommodation:admin`. Anyone dropped becomes " +
            "unroomed; anyone added is moved out of whatever room they were in, " +
            "since a participant occupies at most one room.",
          security: bearer,
          parameters: [pathParam("roomId", "Room id.")],
          responses: {
            200: envelope("Result", "result", roomOccupantsResultSchema),
            400: errors[400](),
            401: errors[401](),
            403: errors[403](),
            404: errors[404]("Room"),
          },
        }),
        requireAnyScope("accommodation:rooms", "accommodation:admin"),
        validateJson(setRoomOccupantsBodySchema, "Невалидни настанени"),
        async (c) => {
          // Multi-row rewrite: removals and additions must commit together, or a
          // failure mid-way would leave people in two rooms or none.
          const result = await dependencies.unitOfWork.run((scope) =>
            setRoomOccupantsFn(
              {
                roomId: c.req.param("roomId"),
                registrationIds: c.req.valid("json").registrationIds,
                assignedBy: c.get("principal").subject,
              },
              scope,
            ),
          );
          return c.json({ result });
        },
      )
  );
}
