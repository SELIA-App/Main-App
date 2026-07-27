import { z } from "zod";
import { baseEntitySchema } from "../base";

/** Hotel catalog entry — reference data, reused across editions. */
export const hotelDataSchema = z.object({
  name: z.string().min(1),
  shortName: z.string().nullable(),
  address: z.string().nullable(),
});
export type HotelData = z.infer<typeof hotelDataSchema>;

export const hotelSchema = baseEntitySchema.merge(hotelDataSchema);
export type Hotel = z.infer<typeof hotelSchema>;

export const createHotelInputSchema = z.object({
  name: z.string().min(1),
  shortName: z.string().nullish(),
  address: z.string().nullish(),
});
export type CreateHotelInput = z.infer<typeof createHotelInputSchema>;

export const updateHotelSchema = createHotelInputSchema.partial();
export type UpdateHotel = z.infer<typeof updateHotelSchema>;

/**
 * A hotel's allotment for one event. `capacity` is the number the placement
 * algorithm respects; `null` means unbounded. A *manual* placement may exceed
 * it, so an operator can deliberately overbook.
 */
export const eventHotelDataSchema = z.object({
  eventId: z.uuid(),
  hotelId: z.uuid(),
  capacity: z.number().int().nonnegative().nullable(),
  position: z.number().int(),
});
export type EventHotelData = z.infer<typeof eventHotelDataSchema>;

export const eventHotelSchema = baseEntitySchema.merge(eventHotelDataSchema);
export type EventHotel = z.infer<typeof eventHotelSchema>;

export const createEventHotelInputSchema = z.object({
  eventId: z.uuid(),
  hotelId: z.uuid(),
  capacity: z.number().int().nonnegative().nullish(),
  position: z.number().int().default(0),
});
export type CreateEventHotelInput = z.infer<typeof createEventHotelInputSchema>;

/** Add-hotel-to-event body: `eventId` comes from the path. */
export const createEventHotelBodySchema = createEventHotelInputSchema.omit({
  eventId: true,
});
export type CreateEventHotelBody = z.infer<typeof createEventHotelBodySchema>;

export const updateEventHotelSchema = z.object({
  capacity: z.number().int().nonnegative().nullish(),
  position: z.number().int().optional(),
});
export type UpdateEventHotel = z.infer<typeof updateEventHotelSchema>;

/**
 * A room in a hotel, for one event. Labels are free text because the real ones
 * are ad-hoc ("210", "5//2", "Къща 11-хол"). `capacity` is advisory — exceeding
 * it warns, it never rejects.
 */
export const roomDataSchema = z.object({
  eventHotelId: z.uuid(),
  label: z.string().min(1),
  capacity: z.number().int().positive().nullable(),
});
export type RoomData = z.infer<typeof roomDataSchema>;

export const roomSchema = baseEntitySchema.merge(roomDataSchema);
export type Room = z.infer<typeof roomSchema>;

export const createRoomInputSchema = z.object({
  eventHotelId: z.uuid(),
  label: z.string().min(1),
  capacity: z.number().int().positive().nullish(),
});
export type CreateRoomInput = z.infer<typeof createRoomInputSchema>;

/** Create-room body: `eventHotelId` comes from the path. */
export const createRoomBodySchema = createRoomInputSchema.omit({
  eventHotelId: true,
});
export type CreateRoomBody = z.infer<typeof createRoomBodySchema>;

export const updateRoomSchema = createRoomBodySchema.partial();
export type UpdateRoom = z.infer<typeof updateRoomSchema>;

/**
 * A participant's room, set by hand in the hotel view. One room per
 * registration.
 */
export const roomAssignmentDataSchema = z.object({
  roomId: z.uuid(),
  registrationId: z.uuid(),
  /** Logto subject of the staff member who placed them. */
  assignedBy: z.string().nullable(),
});
export type RoomAssignmentData = z.infer<typeof roomAssignmentDataSchema>;

export const roomAssignmentSchema = baseEntitySchema.merge(
  roomAssignmentDataSchema,
);
export type RoomAssignment = z.infer<typeof roomAssignmentSchema>;

export const createRoomAssignmentInputSchema = z.object({
  roomId: z.uuid(),
  registrationId: z.uuid(),
  assignedBy: z.string().nullish(),
});
export type CreateRoomAssignmentInput = z.infer<
  typeof createRoomAssignmentInputSchema
>;

/**
 * Replace a room's occupants wholesale — the shape the hotel UI's room editor
 * works in (it knows the room's resulting member list, not a diff).
 */
export const setRoomOccupantsBodySchema = z.object({
  registrationIds: z.array(z.uuid()),
});
export type SetRoomOccupantsBody = z.infer<typeof setRoomOccupantsBodySchema>;
