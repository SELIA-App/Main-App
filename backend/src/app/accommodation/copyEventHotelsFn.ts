import {
  DomainError,
  type EventHotelRepository,
  type EventRepository,
  type RoomRepository,
} from "../../core";

/** The source or target event of a hotel copy does not exist. */
export class CopyHotelsEventNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Състезанието не е намерено") {
    super(message);
  }
}

/**
 * The target event already has hotels. Copying is only for setting up an
 * event's accommodation from scratch — never merged into an existing setup.
 */
export class EventHotelsAlreadyConfiguredError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Състезанието вече има добавени хотели") {
    super(message);
  }
}

interface Payload {
  sourceEventId: string;
  targetEventId: string;
}

interface Dependencies {
  eventRepository: EventRepository;
  eventHotelRepository: EventHotelRepository;
  roomRepository: RoomRepository;
}

export interface CopyEventHotelsResult {
  /** Hotels added to the target event. */
  hotels: number;
  /** Rooms created under those hotels. */
  rooms: number;
}

/**
 * Clones an event's hotel inventory onto another event: each hotel's allotment
 * (capacity, position) and its rooms (label, capacity), with fresh ids.
 * Placements, occupants, payments and other event state are deliberately not
 * copied — they belong to the edition, not its configuration.
 *
 * Only onto an event with no hotels yet: a target that already has any is
 * refused (409), so a copy never merges into — or partly duplicates — an
 * existing setup.
 *
 * Multi-write with a read-then-write invariant: call through the unit of work
 * with serializable isolation.
 */
export async function copyEventHotelsFn(
  { sourceEventId, targetEventId }: Payload,
  { eventRepository, eventHotelRepository, roomRepository }: Dependencies,
): Promise<CopyEventHotelsResult> {
  const [source, target] = await Promise.all([
    eventRepository.get(sourceEventId),
    eventRepository.get(targetEventId),
  ]);
  if (!source) throw new CopyHotelsEventNotFoundError("Състезанието, от което се копира, не е намерено");
  if (!target) throw new CopyHotelsEventNotFoundError("Състезанието не е намерено");

  const targetEventHotels = await eventHotelRepository.listByEvent(targetEventId);
  if (targetEventHotels.length > 0) throw new EventHotelsAlreadyConfiguredError();

  const toCopy = await eventHotelRepository.listByEvent(sourceEventId);
  if (toCopy.length === 0) return { hotels: 0, rooms: 0 };

  const sourceRooms = await roomRepository.listByEventHotels(
    toCopy.map((eventHotel) => eventHotel.id),
  );
  const roomsByEventHotel = Map.groupBy(
    sourceRooms,
    (room) => room.eventHotelId,
  );

  let rooms = 0;
  for (const sourceEventHotel of toCopy) {
    const eventHotel = await eventHotelRepository.create({
      eventId: targetEventId,
      hotelId: sourceEventHotel.hotelId,
      capacity: sourceEventHotel.capacity,
      position: sourceEventHotel.position,
    });

    for (const sourceRoom of roomsByEventHotel.get(sourceEventHotel.id) ?? []) {
      await roomRepository.create({
        eventHotelId: eventHotel.id,
        label: sourceRoom.label,
        capacity: sourceRoom.capacity,
      });
      rooms++;
    }
  }

  return { hotels: toCopy.length, rooms };
}
