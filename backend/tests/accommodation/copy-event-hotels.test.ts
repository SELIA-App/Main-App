import { describe, expect, test } from "bun:test";
import {
  CopyHotelsEventNotFoundError,
  copyEventHotelsFn,
  EventHotelsAlreadyConfiguredError,
} from "../../src/app/accommodation/copyEventHotelsFn";
import type {
  Event,
  EventHotel,
  EventHotelRepository,
  EventRepository,
  Room,
  RoomRepository,
} from "../../src/core";

const SOURCE = "event-source";
const TARGET = "event-target";

const eventRepository = {
  get: async (id: string) =>
    id === SOURCE || id === TARGET ? ({ id } as Event) : null,
} as unknown as EventRepository;

const sourceEventHotels = [
  { id: "seh-1", eventId: SOURCE, hotelId: "hotel-1", capacity: 80, position: 1 },
  { id: "seh-2", eventId: SOURCE, hotelId: "hotel-2", capacity: null, position: 2 },
] as EventHotel[];

const sourceRooms = [
  { id: "r-1", eventHotelId: "seh-1", label: "101", capacity: 2 },
  { id: "r-2", eventHotelId: "seh-2", label: "5//2", capacity: null },
] as Room[];

function fakes(targetEventHotels: EventHotel[]) {
  const createdEventHotels: Record<string, unknown>[] = [];
  const createdRooms: Record<string, unknown>[] = [];

  const eventHotelRepository = {
    listByEvent: async (eventId: string) =>
      eventId === SOURCE ? sourceEventHotels : targetEventHotels,
    create: async (input: Record<string, unknown>) => {
      const row = { id: `new-eh-${createdEventHotels.length + 1}`, ...input };
      createdEventHotels.push(row);
      return row as EventHotel;
    },
  } as unknown as EventHotelRepository;

  const roomRepository = {
    listByEventHotels: async (ids: string[]) =>
      sourceRooms.filter((room) => ids.includes(room.eventHotelId)),
    create: async (input: Record<string, unknown>) => {
      createdRooms.push(input);
      return input as unknown as Room;
    },
  } as unknown as RoomRepository;

  return {
    dependencies: { eventRepository, eventHotelRepository, roomRepository },
    createdEventHotels,
    createdRooms,
  };
}

describe("copyEventHotelsFn", () => {
  test("copies every hotel with its capacity, position and rooms", async () => {
    const f = fakes([]);
    const result = await copyEventHotelsFn(
      { sourceEventId: SOURCE, targetEventId: TARGET },
      f.dependencies,
    );

    expect(result).toEqual({ hotels: 2, rooms: 2 });
    expect(f.createdEventHotels).toEqual([
      { id: "new-eh-1", eventId: TARGET, hotelId: "hotel-1", capacity: 80, position: 1 },
      { id: "new-eh-2", eventId: TARGET, hotelId: "hotel-2", capacity: null, position: 2 },
    ]);
    expect(f.createdRooms).toEqual([
      { eventHotelId: "new-eh-1", label: "101", capacity: 2 },
      { eventHotelId: "new-eh-2", label: "5//2", capacity: null },
    ]);
  });

  test("refuses a target that already has any hotel, writing nothing", async () => {
    const f = fakes([
      { id: "teh-1", eventId: TARGET, hotelId: "hotel-3", capacity: 10, position: 0 },
    ] as EventHotel[]);

    await expect(
      copyEventHotelsFn(
        { sourceEventId: SOURCE, targetEventId: TARGET },
        f.dependencies,
      ),
    ).rejects.toBeInstanceOf(EventHotelsAlreadyConfiguredError);
    expect(f.createdEventHotels).toHaveLength(0);
    expect(f.createdRooms).toHaveLength(0);
  });

  test("rejects an unknown source or target event", async () => {
    const f = fakes([]);
    await expect(
      copyEventHotelsFn(
        { sourceEventId: "missing", targetEventId: TARGET },
        f.dependencies,
      ),
    ).rejects.toBeInstanceOf(CopyHotelsEventNotFoundError);
    await expect(
      copyEventHotelsFn(
        { sourceEventId: SOURCE, targetEventId: "missing" },
        f.dependencies,
      ),
    ).rejects.toBeInstanceOf(CopyHotelsEventNotFoundError);
    expect(f.createdEventHotels).toHaveLength(0);
  });
});
