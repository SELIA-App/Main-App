import { describe, expect, test } from "bun:test";
import { createEventFn } from "../../src/app/event/createEventFn";
import type {
  Event,
  EventHotel,
  EventHotelRepository,
  EventRepository,
  EventTypeRepository,
  Room,
  RoomRepository,
} from "../../src/core";

const TYPE_ID = "9bfe9877-c1d6-4bb0-b41a-d1bafadf4bdb";

const latestEvent = {
  id: "event-latest-empty",
  eventTypeId: TYPE_ID,
  startsAt: new Date("2026-10-01T00:00:00Z"),
} as Event;

const configuredEvent = {
  id: "event-configured",
  eventTypeId: TYPE_ID,
  startsAt: new Date("2025-10-01T00:00:00Z"),
} as Event;

const sourceEventHotels = [
  {
    id: "source-event-hotel-1",
    eventId: configuredEvent.id,
    hotelId: "hotel-1",
    capacity: 120,
    position: 1,
  },
  {
    id: "source-event-hotel-2",
    eventId: configuredEvent.id,
    hotelId: "hotel-2",
    capacity: null,
    position: 2,
  },
] as EventHotel[];

const sourceRooms = [
  {
    id: "source-room-1",
    eventHotelId: sourceEventHotels[0]!.id,
    label: "101",
    capacity: 3,
  },
  {
    id: "source-room-2",
    eventHotelId: sourceEventHotels[0]!.id,
    label: "102",
    capacity: null,
  },
  {
    id: "source-room-3",
    eventHotelId: sourceEventHotels[1]!.id,
    label: "Къща 11-хол",
    capacity: 4,
  },
] as Room[];

describe("createEventFn — accommodation defaults", () => {
  test("copies hotels and rooms from the latest configured event of the same type", async () => {
    const createdEventHotels: EventHotel[] = [];
    const createdRooms: Room[] = [];
    let eventHotelSequence = 0;

    const eventRepository = {
      findBySlug: async () => null,
      getAll: async () => [latestEvent, configuredEvent],
      create: async (input: Record<string, unknown>) =>
        ({ id: "new-event", ...input }) as Event,
    } as unknown as EventRepository;

    const eventHotelRepository = {
      listByEvent: async (eventId: string) =>
        eventId === configuredEvent.id ? sourceEventHotels : [],
      create: async (input: Record<string, unknown>) => {
        const row = {
          id: `new-event-hotel-${++eventHotelSequence}`,
          ...input,
        } as EventHotel;
        createdEventHotels.push(row);
        return row;
      },
    } as unknown as EventHotelRepository;

    const roomRepository = {
      listByEventHotels: async (eventHotelIds: string[]) =>
        sourceRooms.filter((room) => eventHotelIds.includes(room.eventHotelId)),
      create: async (input: Record<string, unknown>) => {
        const row = {
          id: `new-room-${createdRooms.length + 1}`,
          ...input,
        } as Room;
        createdRooms.push(row);
        return row;
      },
    } as unknown as RoomRepository;

    const event = await createEventFn(
      {
        name: "SELIA 2027",
        eventTypeId: TYPE_ID,
        startsAt: new Date("2027-10-01T00:00:00Z"),
        endsAt: new Date("2027-10-03T00:00:00Z"),
      },
      {
        eventRepository,
        eventTypeRepository: {
          get: async () => ({ id: TYPE_ID }),
        } as unknown as EventTypeRepository,
        eventHotelRepository,
        roomRepository,
      },
    );

    expect(event.id).toBe("new-event");
    expect(createdEventHotels).toEqual([
      {
        id: "new-event-hotel-1",
        eventId: "new-event",
        hotelId: "hotel-1",
        capacity: 120,
        position: 1,
      },
      {
        id: "new-event-hotel-2",
        eventId: "new-event",
        hotelId: "hotel-2",
        capacity: null,
        position: 2,
      },
    ]);
    expect(createdRooms).toEqual([
      {
        id: "new-room-1",
        eventHotelId: "new-event-hotel-1",
        label: "101",
        capacity: 3,
      },
      {
        id: "new-room-2",
        eventHotelId: "new-event-hotel-1",
        label: "102",
        capacity: null,
      },
      {
        id: "new-room-3",
        eventHotelId: "new-event-hotel-2",
        label: "Къща 11-хол",
        capacity: 4,
      },
    ]);
  });

  test("creates an untyped event without looking for accommodation defaults", async () => {
    let searchedForEvents = false;
    const event = await createEventFn(
      {
        name: "Standalone event",
        eventTypeId: null,
        startsAt: new Date("2027-10-01T00:00:00Z"),
        endsAt: new Date("2027-10-03T00:00:00Z"),
      },
      {
        eventRepository: {
          findBySlug: async () => null,
          getAll: async () => {
            searchedForEvents = true;
            return [];
          },
          create: async (input: Record<string, unknown>) =>
            ({ id: "new-event", ...input }) as Event,
        } as unknown as EventRepository,
        eventTypeRepository: {} as EventTypeRepository,
        eventHotelRepository: {} as EventHotelRepository,
        roomRepository: {} as RoomRepository,
      },
    );

    expect(event.id).toBe("new-event");
    expect(searchedForEvents).toBe(false);
  });
});
