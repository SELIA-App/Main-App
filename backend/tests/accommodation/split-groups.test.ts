import { describe, expect, test } from "bun:test";
import {
  assignTravelGroupFn,
  listTravelGroupsFn,
  setTravelGroupNoteFn,
  splitTravelGroupFn,
  syncTravelGroupsFn,
} from "../../src/app/accommodation/travelGroupFns";
import { listOperationalParticipantsFn } from "../../src/app/accommodation/viewFns";
import { makeAccommodationDeps, registration } from "./fakes";

/**
 * Splitting a travel group into hand-made subgroups, and moving people between
 * groups — a group that divides at the last minute, part of it without
 * accommodation.
 */

const EVENT = "event-1";

async function setup() {
  const deps = makeAccommodationDeps({
    schools: [
      { id: "s1", fullName: "School One", shortName: "S1", settlement: "Sofia" },
    ],
    hotels: [{ id: "h1", name: "Beta" }],
    eventHotels: [
      { id: "eh1", eventId: EVENT, hotelId: "h1", capacity: null, position: 0 },
      { id: "eh2", eventId: EVENT, hotelId: "h1", capacity: null, position: 1 },
    ],
    rooms: [
      { id: "room1", eventHotelId: "eh1", label: "101", capacity: null },
      { id: "room2", eventHotelId: "eh2", label: "201", capacity: null },
    ],
    registrations: [
      registration({ id: "r1", schoolId: "s1" }),
      registration({ id: "r2", schoolId: "s1" }),
      registration({ id: "r3", schoolId: "s1" }),
    ],
  });
  const { groups } = await syncTravelGroupsFn({ eventId: EVENT }, deps.dependencies);
  const schoolGroupId = groups[0]?.id as string;
  await deps.stores.placements.create({
    eventId: EVENT,
    travelGroupId: schoolGroupId,
    eventHotelId: "eh1",
    source: "algorithm",
    pinned: false,
  });
  await deps.stores.roomAssignments.create({ roomId: "room1", registrationId: "r1" });
  await deps.stores.roomAssignments.create({ roomId: "room1", registrationId: "r2" });
  return { ...deps, schoolGroupId };
}

const membersOf = async (
  dependencies: Awaited<ReturnType<typeof setup>>["dependencies"],
  groupId: string,
) =>
  (await listTravelGroupsFn({ eventId: EVENT }, dependencies))
    .find((entry) => entry.group.id === groupId)
    ?.members.map((member) => member.id) ?? null;

const placementOf = (
  stores: Awaited<ReturnType<typeof setup>>["stores"],
  groupId: string,
) =>
  [...stores.placements.rows.values()].find(
    (row) => row.travelGroupId === groupId,
  ) ?? null;

const roomedIds = (stores: Awaited<ReturnType<typeof setup>>["stores"]) =>
  [...stores.roomAssignments.rows.values()].map((row) => row.registrationId).sort();

describe("splitTravelGroupFn", () => {
  test("splits members into a numbered subgroup in the same hotel", async () => {
    const { stores, dependencies, schoolGroupId } = await setup();

    const subgroup = await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: schoolGroupId,
        registrationIds: ["r1", "r3"],
        assignedBy: "admin",
      },
      dependencies,
    );

    expect(subgroup.name).toBe("S1 - Sofia (2)");
    expect(await membersOf(dependencies, subgroup.id)).toEqual(["r1", "r3"]);
    expect(await membersOf(dependencies, schoolGroupId)).toEqual(["r2"]);
    expect(placementOf(stores, subgroup.id)).toMatchObject({
      eventHotelId: "eh1",
      source: "manual",
      pinned: true,
    });
    // Same hotel: rooms are kept.
    expect(roomedIds(stores)).toEqual(["r1", "r2"]);
  });

  test("a subgroup without a hotel releases its members' rooms", async () => {
    const { stores, dependencies, schoolGroupId } = await setup();

    const subgroup = await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: schoolGroupId,
        registrationIds: ["r1"],
        eventHotelId: null,
        assignedBy: "admin",
      },
      dependencies,
    );

    expect(placementOf(stores, subgroup.id)).toBeNull();
    expect(roomedIds(stores)).toEqual(["r2"]);
  });

  test("refuses people who aren't in the group", async () => {
    const { dependencies, schoolGroupId } = await setup();
    await expect(
      splitTravelGroupFn(
        {
          eventId: EVENT,
          travelGroupId: schoolGroupId,
          registrationIds: ["r1", "someone-else"],
          assignedBy: "admin",
        },
        dependencies,
      ),
    ).rejects.toThrow(/не са членове на тази група/);
  });

  test("refuses a hotel outside the event", async () => {
    const { dependencies, schoolGroupId } = await setup();
    await expect(
      splitTravelGroupFn(
        {
          eventId: EVENT,
          travelGroupId: schoolGroupId,
          registrationIds: ["r1"],
          eventHotelId: "eh-elsewhere",
          assignedBy: "admin",
        },
        dependencies,
      ),
    ).rejects.toThrow(/не е добавен към това състезание/);
  });

  test("splitting a whole subgroup numbers off the original name and deletes the emptied one", async () => {
    const { stores, dependencies, schoolGroupId } = await setup();
    const first = await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: schoolGroupId,
        registrationIds: ["r1"],
        assignedBy: "admin",
      },
      dependencies,
    );

    const second = await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: first.id,
        registrationIds: ["r1"],
        assignedBy: "admin",
      },
      dependencies,
    );

    expect(second.name).toBe("S1 - Sofia (3)");
    expect(stores.travelGroups.rows.has(first.id)).toBe(false);
  });

  test("someone who registers later joins the school's main group", async () => {
    const { stores, dependencies, schoolGroupId } = await setup();
    await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: schoolGroupId,
        registrationIds: ["r1", "r2", "r3"],
        eventHotelId: null,
        assignedBy: "admin",
      },
      dependencies,
    );

    await stores.registrations.create(registration({ id: "r4", schoolId: "s1" }));

    expect(await membersOf(dependencies, schoolGroupId)).toEqual(["r4"]);
  });
});

describe("assignTravelGroupFn", () => {
  test("returning the last member deletes the subgroup and frees a room in the other hotel", async () => {
    const { stores, dependencies, schoolGroupId } = await setup();
    const subgroup = await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: schoolGroupId,
        registrationIds: ["r3"],
        eventHotelId: "eh2",
        assignedBy: "admin",
      },
      dependencies,
    );
    await stores.roomAssignments.create({ roomId: "room2", registrationId: "r3" });

    await assignTravelGroupFn(
      {
        eventId: EVENT,
        registrationId: "r3",
        travelGroupId: null,
        assignedBy: "admin",
      },
      dependencies,
    );

    expect(await membersOf(dependencies, schoolGroupId)).toEqual(["r1", "r2", "r3"]);
    expect(stores.travelGroups.rows.has(subgroup.id)).toBe(false);
    expect(roomedIds(stores)).toEqual(["r1", "r2"]);
  });

  test("moving into a group in the same hotel keeps the room", async () => {
    const { stores, dependencies, schoolGroupId } = await setup();
    const subgroup = await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: schoolGroupId,
        registrationIds: ["r3"],
        assignedBy: "admin",
      },
      dependencies,
    );

    await assignTravelGroupFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        travelGroupId: subgroup.id,
        assignedBy: "admin",
      },
      dependencies,
    );

    expect(await membersOf(dependencies, subgroup.id)).toEqual(["r1", "r3"]);
    expect(roomedIds(stores)).toEqual(["r1", "r2"]);
  });
});

describe("listOperationalParticipantsFn", () => {
  test("flags people moved into their group by hand", async () => {
    const { dependencies, schoolGroupId } = await setup();
    const subgroup = await splitTravelGroupFn(
      {
        eventId: EVENT,
        travelGroupId: schoolGroupId,
        registrationIds: ["r1"],
        assignedBy: "admin",
      },
      dependencies,
    );

    const { participants } = await listOperationalParticipantsFn(
      { eventId: EVENT },
      dependencies,
    );
    const groupOf = (id: string) =>
      participants.find((row) => row.registration.id === id)?.travelGroup;

    expect(groupOf("r1")).toMatchObject({
      id: subgroup.id,
      name: "S1 - Sofia (2)",
      manual: true,
    });
    expect(groupOf("r2")).toMatchObject({ id: schoolGroupId, manual: false });
  });
});

describe("setTravelGroupNoteFn", () => {
  test("every member's row carries the group's note until it is cleared", async () => {
    const { dependencies, schoolGroupId } = await setup();
    const notesOf = async () =>
      (
        await listOperationalParticipantsFn({ eventId: EVENT }, dependencies)
      ).participants.map((row) => row.travelGroup?.note);

    await setTravelGroupNoteFn(
      { eventId: EVENT, travelGroupId: schoolGroupId, note: "Пристигат в 14:00" },
      dependencies,
    );
    expect(await notesOf()).toEqual([
      "Пристигат в 14:00",
      "Пристигат в 14:00",
      "Пристигат в 14:00",
    ]);

    await setTravelGroupNoteFn(
      { eventId: EVENT, travelGroupId: schoolGroupId, note: null },
      dependencies,
    );
    expect(await notesOf()).toEqual([null, null, null]);
  });

  test("refuses a group from another event", async () => {
    const { dependencies, schoolGroupId } = await setup();
    await expect(
      setTravelGroupNoteFn(
        { eventId: "event-2", travelGroupId: schoolGroupId, note: "x" },
        dependencies,
      ),
    ).rejects.toThrow("Групата за пътуване не е намерена");
  });
});
