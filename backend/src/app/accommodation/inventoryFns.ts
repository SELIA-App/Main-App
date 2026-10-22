import {
  DomainError,
  type Bus,
  type BusAssignmentRepository,
  type BusRepository,
  type CreateBusBody,
  type CreateEventHotelBody,
  type CreateHotelInput,
  type CreateRoomBody,
  type EventHotel,
  type EventHotelRepository,
  type GroupPlacementRepository,
  type Hotel,
  type HotelRepository,
  type Room,
  type RoomAssignmentRepository,
  type RoomRepository,
  type UpdateBus,
  type UpdateEventHotel,
  type UpdateHotel,
  type UpdateRoom,
} from "../../core";

/** Inventory the caller referenced doesn't exist (or is in another event). */
export class InventoryNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Не е намерено") {
    super(message);
  }
}

/**
 * Deleting inventory that is still in use. Deliberately a conflict rather than a
 * cascade: removing a hotel mid-event would silently unplace everyone in it.
 */
export class InventoryInUseError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Все още се използва") {
    super(message);
  }
}

// --- Hotel catalog ---------------------------------------------------------

export function listHotelsFn(
  dependencies: { hotelRepository: HotelRepository },
): Promise<Hotel[]> {
  return dependencies.hotelRepository.listAll();
}

export function createHotelFn(
  payload: CreateHotelInput,
  dependencies: { hotelRepository: HotelRepository },
): Promise<Hotel> {
  // A duplicate name violates the unique index; the storage adapter turns that
  // into a UniqueConstraintError (409), so no pre-check race here.
  return dependencies.hotelRepository.create(payload);
}

export async function updateHotelFn(
  payload: { id: string; input: UpdateHotel },
  dependencies: { hotelRepository: HotelRepository },
): Promise<Hotel> {
  const updated = await dependencies.hotelRepository.update(
    payload.id,
    payload.input,
  );
  if (!updated) throw new InventoryNotFoundError("Хотелът не е намерен");
  return updated;
}

// --- Per-event hotels ------------------------------------------------------

export function listEventHotelsFn(
  payload: { eventId: string },
  dependencies: { eventHotelRepository: EventHotelRepository },
): Promise<EventHotel[]> {
  return dependencies.eventHotelRepository.listByEvent(payload.eventId);
}

export async function addEventHotelFn(
  payload: { eventId: string; input: CreateEventHotelBody },
  dependencies: {
    eventHotelRepository: EventHotelRepository;
    hotelRepository: HotelRepository;
  },
): Promise<EventHotel> {
  const hotel = await dependencies.hotelRepository.get(payload.input.hotelId);
  if (!hotel) throw new InventoryNotFoundError("Хотелът не е намерен");
  return dependencies.eventHotelRepository.create({
    eventId: payload.eventId,
    hotelId: payload.input.hotelId,
    capacity: payload.input.capacity ?? null,
    position: payload.input.position,
  });
}

export async function updateEventHotelFn(
  payload: { eventId: string; eventHotelId: string; input: UpdateEventHotel },
  dependencies: { eventHotelRepository: EventHotelRepository },
): Promise<EventHotel> {
  const existing = await dependencies.eventHotelRepository.get(
    payload.eventHotelId,
  );
  if (!existing || existing.eventId !== payload.eventId) {
    throw new InventoryNotFoundError("Хотелът не е добавен към това състезание");
  }
  const updated = await dependencies.eventHotelRepository.update(
    payload.eventHotelId,
    payload.input,
  );
  if (!updated) throw new InventoryNotFoundError("Хотелът не е добавен към това състезание");
  return updated;
}

/**
 * Removes a hotel from an event. Refuses while groups are still placed there —
 * the operator must move them first, so nobody is silently unplaced.
 */
export async function removeEventHotelFn(
  payload: { eventId: string; eventHotelId: string },
  dependencies: {
    eventHotelRepository: EventHotelRepository;
    groupPlacementRepository: GroupPlacementRepository;
    roomRepository: RoomRepository;
    roomAssignmentRepository: RoomAssignmentRepository;
  },
): Promise<void> {
  const existing = await dependencies.eventHotelRepository.get(
    payload.eventHotelId,
  );
  if (!existing || existing.eventId !== payload.eventId) {
    throw new InventoryNotFoundError("Хотелът не е добавен към това състезание");
  }
  const placements = await dependencies.groupPlacementRepository.listByEventHotel(
    payload.eventHotelId,
  );
  if (placements.length > 0) {
    throw new InventoryInUseError(
      `В този хотел все още има настанени групи: ${placements.length}`,
    );
  }
  const rooms = await dependencies.roomRepository.listByEventHotel(
    payload.eventHotelId,
  );
  if (rooms.length > 0) {
    const roomIds = rooms.map((r) => r.id);
    const assignments = await dependencies.roomAssignmentRepository.listByRooms(
      roomIds,
    );
    if (assignments.length > 0) {
      throw new InventoryInUseError(
        `В стаите на този хотел все още има настанени участници: ${assignments.length}`,
      );
    }
  }
  await dependencies.eventHotelRepository.delete(payload.eventHotelId);
}

// --- Rooms -----------------------------------------------------------------

export async function listRoomsFn(
  payload: { eventId: string; eventHotelId: string },
  dependencies: {
    eventHotelRepository: EventHotelRepository;
    roomRepository: RoomRepository;
  },
): Promise<Room[]> {
  await assertEventHotel(payload, dependencies);
  return dependencies.roomRepository.listByEventHotel(payload.eventHotelId);
}

export async function createRoomFn(
  payload: { eventId: string; eventHotelId: string; input: CreateRoomBody },
  dependencies: {
    eventHotelRepository: EventHotelRepository;
    roomRepository: RoomRepository;
  },
): Promise<Room> {
  await assertEventHotel(payload, dependencies);
  return dependencies.roomRepository.create({
    eventHotelId: payload.eventHotelId,
    label: payload.input.label,
    capacity: payload.input.capacity ?? null,
  });
}

export async function updateRoomFn(
  payload: { roomId: string; input: UpdateRoom },
  dependencies: { roomRepository: RoomRepository },
): Promise<Room> {
  const updated = await dependencies.roomRepository.update(
    payload.roomId,
    payload.input,
  );
  if (!updated) throw new InventoryNotFoundError("Стаята не е намерена");
  return updated;
}

/** Refuses while occupants are still assigned to this room. */
export async function deleteRoomFn(
  payload: { roomId: string },
  dependencies: {
    roomRepository: RoomRepository;
    roomAssignmentRepository: RoomAssignmentRepository;
  },
): Promise<void> {
  const existing = await dependencies.roomRepository.get(payload.roomId);
  if (!existing) throw new InventoryNotFoundError("Стаята не е намерена");
  const assignments = await dependencies.roomAssignmentRepository.listByRooms([
    payload.roomId,
  ]);
  if (assignments.length > 0) {
    throw new InventoryInUseError(
      `В тази стая все още има настанени участници: ${assignments.length}`,
    );
  }
  await dependencies.roomRepository.delete(payload.roomId);
}

async function assertEventHotel(
  payload: { eventId: string; eventHotelId: string },
  dependencies: { eventHotelRepository: EventHotelRepository },
): Promise<void> {
  const eventHotel = await dependencies.eventHotelRepository.get(
    payload.eventHotelId,
  );
  if (!eventHotel || eventHotel.eventId !== payload.eventId) {
    throw new InventoryNotFoundError("Хотелът не е добавен към това състезание");
  }
}

// --- Buses -----------------------------------------------------------------

export function listBusesFn(
  payload: { eventId: string },
  dependencies: { busRepository: BusRepository },
): Promise<Bus[]> {
  return dependencies.busRepository.listByEvent(payload.eventId);
}

export function createBusFn(
  payload: { eventId: string; input: CreateBusBody },
  dependencies: { busRepository: BusRepository },
): Promise<Bus> {
  return dependencies.busRepository.create({
    eventId: payload.eventId,
    name: payload.input.name,
    operator: payload.input.operator ?? null,
    capacity: payload.input.capacity ?? null,
    transportationType: payload.input.transportationType,
    departurePoint: payload.input.departurePoint ?? null,
    departsAt: payload.input.departsAt ?? null,
    escortSubjects: [],
  });
}

export async function updateBusFn(
  payload: { eventId: string; busId: string; input: UpdateBus },
  dependencies: { busRepository: BusRepository },
): Promise<Bus> {
  const existing = await dependencies.busRepository.get(payload.busId);
  if (!existing || existing.eventId !== payload.eventId) {
    throw new InventoryNotFoundError("Автобусът не е намерен");
  }
  const updated = await dependencies.busRepository.update(
    payload.busId,
    payload.input,
  );
  if (!updated) throw new InventoryNotFoundError("Автобусът не е намерен");
  return updated;
}

/** Refuses while passengers are still assigned, for the same reason as hotels. */
export async function deleteBusFn(
  payload: { eventId: string; busId: string },
  dependencies: {
    busRepository: BusRepository;
    busAssignmentRepository: BusAssignmentRepository;
  },
): Promise<void> {
  const existing = await dependencies.busRepository.get(payload.busId);
  if (!existing || existing.eventId !== payload.eventId) {
    throw new InventoryNotFoundError("Автобусът не е намерен");
  }
  const assignments = await dependencies.busAssignmentRepository.listByBus(
    payload.busId,
  );
  if (assignments.length > 0) {
    throw new InventoryInUseError(
      `В този автобус все още има разпределени участници: ${assignments.length}`,
    );
  }
  await dependencies.busRepository.delete(payload.busId);
}

// --- Room occupancy (the hotel view's core write) --------------------------

/**
 * Replaces a room's occupants wholesale — the shape the room editor works in.
 * Anyone dropped becomes unroomed; anyone added is moved out of whatever room
 * they were in (one room per registration).
 *
 * Must run in a transaction: it is a multi-row rewrite.
 */
export async function setRoomOccupantsFn(
  payload: {
    roomId: string;
    registrationIds: string[];
    assignedBy: string | null;
  },
  dependencies: {
    roomRepository: RoomRepository;
    roomAssignmentRepository: RoomAssignmentRepository;
  },
): Promise<{ occupants: number }> {
  const room = await dependencies.roomRepository.get(payload.roomId);
  if (!room) throw new InventoryNotFoundError("Стаята не е намерена");

  const current = await dependencies.roomAssignmentRepository.listByRooms([
    payload.roomId,
  ]);
  const wanted = new Set(payload.registrationIds);

  const removed = current
    .filter((assignment) => !wanted.has(assignment.registrationId))
    .map((assignment) => assignment.registrationId);
  await dependencies.roomAssignmentRepository.deleteByRegistrations(removed);

  for (const registrationId of payload.registrationIds) {
    await dependencies.roomAssignmentRepository.assign({
      roomId: payload.roomId,
      registrationId,
      assignedBy: payload.assignedBy,
    });
  }

  return { occupants: payload.registrationIds.length };
}
