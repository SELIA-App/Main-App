import {
  DomainError,
  type CreateEventBody,
  type Event,
  type EventHotel,
  type EventHotelRepository,
  type EventRepository,
  type EventTypeRepository,
  type RoomRepository,
} from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";

export class EventTypeNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor(message = "The selected event type does not exist") {
    super(message);
  }
}

interface Dependencies {
  eventRepository: EventRepository;
  eventTypeRepository: EventTypeRepository;
  eventHotelRepository: EventHotelRepository;
  roomRepository: RoomRepository;
}

/**
 * Creates an event. The slug is generated from the name (unique across events),
 * so callers never supply it. An unknown event type is rejected with 400 rather
 * than surfacing as a foreign-key 500.
 *
 * For a typed event, accommodation inventory is initialized from the most
 * recent configured event of the same type. Hotel allotments and room labels /
 * capacities are configuration, so they are copied with fresh ids; placements,
 * occupants, payments and other event state deliberately are not.
 *
 * This is a multi-write use case and must be called through UnitOfWork.
 */
export async function createEventFn(
  payload: CreateEventBody,
  dependencies: Dependencies,
): Promise<Event> {
  const {
    eventRepository,
    eventTypeRepository,
    eventHotelRepository,
    roomRepository,
  } = dependencies;

  if (payload.eventTypeId) {
    const type = await eventTypeRepository.get(payload.eventTypeId);
    if (!type) {
      throw new EventTypeNotFoundError();
    }
  }

  const slug = await uniqueSlug(
    slugify(payload.name),
    async (candidate) => (await eventRepository.findBySlug(candidate)) !== null,
  );

  const sourceEventHotels = payload.eventTypeId
    ? await findLatestAccommodationConfig(
        { eventTypeId: payload.eventTypeId },
        { eventRepository, eventHotelRepository },
      )
    : [];

  const event = await eventRepository.create({ ...payload, slug });
  if (sourceEventHotels.length === 0) return event;

  const sourceRooms = await roomRepository.listByEventHotels(
    sourceEventHotels.map((eventHotel) => eventHotel.id),
  );
  const roomsByEventHotel = Map.groupBy(
    sourceRooms,
    (room) => room.eventHotelId,
  );

  for (const sourceEventHotel of sourceEventHotels) {
    const eventHotel = await eventHotelRepository.create({
      eventId: event.id,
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
    }
  }

  return event;
}

async function findLatestAccommodationConfig(
  payload: { eventTypeId: string },
  dependencies: {
    eventRepository: EventRepository;
    eventHotelRepository: EventHotelRepository;
  },
): Promise<EventHotel[]> {
  const events = await dependencies.eventRepository.getAll({
    constraints: [
      { field: "eventTypeId", operator: "eq", value: payload.eventTypeId },
    ],
    orderBy: { field: "startsAt", direction: "desc" },
  });

  for (const event of events) {
    const eventHotels = await dependencies.eventHotelRepository.listByEvent(
      event.id,
    );
    if (eventHotels.length > 0) return eventHotels;
  }

  return [];
}
