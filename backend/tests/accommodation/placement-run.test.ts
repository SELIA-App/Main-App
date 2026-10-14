import { describe, expect, test } from "bun:test";
import {
  commitPlacementRunFn,
  discardPlacementRunFn,
  moveGroupPlacementFn,
  startPlacementRunFn,
  unplaceGroupFn,
} from "../../src/app/accommodation/placementFns";
import {
  listTravelGroupsFn,
  syncTravelGroupsFn,
} from "../../src/app/accommodation/travelGroupFns";
import { placementRunParamsSchema } from "../../src/core";
import { makeAccommodationDeps, registration } from "./fakes";

/**
 * The dry-run → commit lifecycle, which is what makes re-running the algorithm
 * safe (docs/accommodation-phase0.md Q8). Verified against in-memory
 * repositories — the repo has no test database.
 */

const EVENT = "event-1";
const params = placementRunParamsSchema.parse({});

function setup(options: { capacity?: number | null } = {}) {
  return makeAccommodationDeps({
    schools: [
      { id: "s1", fullName: "School One", shortName: "S1", settlement: "Sofia" },
      { id: "s2", fullName: "School Two", shortName: "S2", settlement: "Plovdiv" },
    ],
    hotels: [{ id: "h1", name: "Beta" }],
    eventHotels: [
      {
        id: "eh1",
        eventId: EVENT,
        hotelId: "h1",
        capacity: options.capacity ?? null,
        position: 0,
      },
    ],
    registrations: [
      registration({ id: "r1", schoolId: "s1" }),
      registration({ id: "r2", schoolId: "s1" }),
      registration({ id: "r3", schoolId: "s2" }),
    ],
  });
}

describe("syncTravelGroupsFn", () => {
  test("creates one group per school and is idempotent", async () => {
    const { stores, dependencies } = setup();

    const first = await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    expect(first.created).toBe(2);
    expect(first.groups.map((g) => g.name).sort()).toEqual([
      "S1 - Sofia",
      "S2 - Plovdiv",
    ]);

    const second = await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    expect(second.created).toBe(0);
    expect(stores.travelGroups.rows.size).toBe(2);
  });

  test("cancelled registrations are neither grouped nor placed", async () => {
    const { dependencies } = makeAccommodationDeps({
      schools: [
        { id: "s1", fullName: "School One", shortName: "S1", settlement: "Sofia" },
      ],
      registrations: [
        registration({ id: "r1", schoolId: "s1", status: "cancelled_by_participant" }),
      ],
    });

    const { created } = await syncTravelGroupsFn(
      { eventId: EVENT },
      dependencies,
    );
    expect(created).toBe(0);
  });

  test("a school-less participant gets a singleton labelled by code, not name", async () => {
    // Names live in Logto and must never be copied into this database.
    const { dependencies } = makeAccommodationDeps({
      registrations: [registration({ id: "r1", code: "24001" })],
    });

    const { groups } = await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.name).toBe("Без училище (24001)");
    expect(groups[0]?.ownerRegistrationId).toBe("r1");
  });
});

describe("startPlacementRunFn", () => {
  test("stores a proposal and writes NO placements", async () => {
    const { stores, dependencies } = setup();

    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );

    expect(run.status).toBe("proposed");
    expect(run.diff?.hotelChanges).toHaveLength(2);
    // The whole point of a dry run.
    expect(stores.placements.rows.size).toBe(0);
  });

  test("the proposal reports occupancy before and after", async () => {
    const { dependencies } = setup({ capacity: 10 });
    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );

    expect(run.diff?.hotelOccupancy).toEqual([
      {
        eventHotelId: "eh1",
        hotelName: "Beta",
        capacity: 10,
        before: 0,
        after: 3,
      },
    ]);
  });
});

describe("commitPlacementRunFn", () => {
  test("applies the stored proposal and marks the run committed", async () => {
    const { stores, dependencies } = setup();
    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );

    const committedAt = new Date("2026-08-01T10:00:00Z");
    const { run: committed } = await commitPlacementRunFn(
      { eventId: EVENT, runId: run.id, committedAt },
      dependencies,
    );

    expect(committed.status).toBe("committed");
    expect(committed.committedAt).toEqual(committedAt);
    expect(stores.placements.rows.size).toBe(2);
    for (const placement of stores.placements.rows.values()) {
      expect(placement.eventHotelId).toBe("eh1");
      expect(placement.runId).toBe(run.id);
    }
  });

  test("committing twice is refused", async () => {
    const { dependencies } = setup();
    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );
    const commit = () =>
      commitPlacementRunFn(
        { eventId: EVENT, runId: run.id, committedAt: new Date() },
        dependencies,
      );

    await commit();
    await expect(commit()).rejects.toThrow(/вече не е предложение/);
  });

  test("a run from another event is not found", async () => {
    const { dependencies } = setup();
    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );

    await expect(
      commitPlacementRunFn(
        { eventId: "other-event", runId: run.id, committedAt: new Date() },
        dependencies,
      ),
    ).rejects.toThrow(/не е намерено/);
  });

  test("applies the reviewed proposal verbatim, not a fresh computation", async () => {
    // A registration added between proposal and commit must NOT sneak in — the
    // operator approved a specific diff.
    const { stores, dependencies } = setup();
    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );

    await stores.registrations.create(
      registration({ id: "r99", schoolId: "s3" }),
    );
    await stores.schools.create({
      id: "s3",
      fullName: "Late School",
      shortName: "S3",
      settlement: "Varna",
    });

    await commitPlacementRunFn(
      { eventId: EVENT, runId: run.id, committedAt: new Date() },
      dependencies,
    );

    // Only the two groups in the approved diff were placed.
    expect(stores.placements.rows.size).toBe(2);
  });

  test("a hotel move releases the movers' rooms", async () => {
    const { stores, dependencies } = setup();

    // Place both groups in eh1, room one participant, then add a second hotel
    // that an unpinned re-run will move a group into.
    await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groups = await listTravelGroupsFn({ eventId: EVENT }, dependencies);
    const s1Group = groups.find((g) => g.group.name === "S1 - Sofia");
    expect(s1Group).toBeDefined();

    await stores.placements.create({
      eventId: EVENT,
      travelGroupId: s1Group?.group.id,
      eventHotelId: "eh-old",
      source: "algorithm",
      pinned: false,
    });
    await stores.roomAssignments.create({
      roomId: "room-old",
      registrationId: "r1",
    });

    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );
    const change = run.diff?.hotelChanges.find(
      (c) => c.travelGroupId === s1Group?.group.id,
    );
    expect(change?.fromEventHotelId).toBe("eh-old");
    expect(change?.clearedRoomAssignments).toBe(1);

    await commitPlacementRunFn(
      { eventId: EVENT, runId: run.id, committedAt: new Date() },
      dependencies,
    );

    expect(stores.roomAssignments.rows.size).toBe(0);
  });
});

describe("discardPlacementRunFn", () => {
  test("leaves placements untouched", async () => {
    const { stores, dependencies } = setup();
    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );

    const discarded = await discardPlacementRunFn(
      { eventId: EVENT, runId: run.id },
      dependencies,
    );

    expect(discarded.status).toBe("discarded");
    expect(stores.placements.rows.size).toBe(0);
  });

  test("a discarded run cannot then be committed", async () => {
    const { dependencies } = setup();
    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );
    await discardPlacementRunFn({ eventId: EVENT, runId: run.id }, dependencies);

    await expect(
      commitPlacementRunFn(
        { eventId: EVENT, runId: run.id, committedAt: new Date() },
        dependencies,
      ),
    ).rejects.toThrow(/вече не е предложение/);
  });
});

describe("moveGroupPlacementFn", () => {
  test("records a manual, pinned placement and clears the old rooms", async () => {
    const { stores, dependencies } = setup();
    await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groups = await listTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groupId = groups[0]?.group.id as string;
    const memberId = groups[0]?.members[0]?.id as string;

    await stores.placements.create({
      eventId: EVENT,
      travelGroupId: groupId,
      eventHotelId: "eh-old",
      source: "algorithm",
      pinned: false,
    });
    await stores.roomAssignments.create({
      roomId: "room-old",
      registrationId: memberId,
    });

    const placement = await moveGroupPlacementFn(
      {
        eventId: EVENT,
        travelGroupId: groupId,
        eventHotelId: "eh1",
        pinned: true,
      },
      dependencies,
    );

    expect(placement).toMatchObject({
      eventHotelId: "eh1",
      source: "manual",
      pinned: true,
    });
    expect(stores.roomAssignments.rows.size).toBe(0);
  });

  test("refuses a hotel that isn't part of the event", async () => {
    const { dependencies } = setup();
    await expect(
      moveGroupPlacementFn(
        {
          eventId: EVENT,
          travelGroupId: "tg-1",
          eventHotelId: "eh-elsewhere",
          pinned: true,
        },
        dependencies,
      ),
    ).rejects.toThrow(/не е добавен към това състезание/);
  });

  test("a pinned manual placement survives the next incremental run", async () => {
    const { stores, dependencies } = setup();
    await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groups = await listTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groupId = groups[0]?.group.id as string;

    await stores.eventHotels.create({
      id: "eh2",
      eventId: EVENT,
      hotelId: "h1",
      capacity: null,
      position: 1,
    });
    await moveGroupPlacementFn(
      { eventId: EVENT, travelGroupId: groupId, eventHotelId: "eh2", pinned: true },
      dependencies,
    );

    const run = await startPlacementRunFn(
      { eventId: EVENT, params, createdBy: "admin" },
      dependencies,
    );

    expect(run.diff?.summary.groupsPinned).toBe(1);
    expect(
      run.diff?.hotelChanges.map((change) => change.travelGroupId),
    ).not.toContain(groupId);
  });
});

describe("unplaceGroupFn", () => {
  test("removes the placement and frees the members' rooms", async () => {
    const { stores, dependencies } = setup();
    await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groups = await listTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groupId = groups[0]?.group.id as string;
    const memberId = groups[0]?.members[0]?.id as string;

    await moveGroupPlacementFn(
      { eventId: EVENT, travelGroupId: groupId, eventHotelId: "eh1", pinned: true },
      dependencies,
    );
    await stores.roomAssignments.create({ roomId: "room-1", registrationId: memberId });

    await unplaceGroupFn({ eventId: EVENT, travelGroupId: groupId }, dependencies);

    expect(
      [...stores.placements.rows.values()].some(
        (row) => row.travelGroupId === groupId,
      ),
    ).toBe(false);
    expect(stores.roomAssignments.rows.size).toBe(0);
  });

  test("leaves an already unplaced group as it is", async () => {
    const { stores, dependencies } = setup();
    await syncTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groups = await listTravelGroupsFn({ eventId: EVENT }, dependencies);
    const groupId = groups[0]?.group.id as string;
    const memberId = groups[0]?.members[0]?.id as string;
    await stores.roomAssignments.create({ roomId: "room-1", registrationId: memberId });

    await unplaceGroupFn({ eventId: EVENT, travelGroupId: groupId }, dependencies);

    expect(stores.roomAssignments.rows.size).toBe(1);
  });

  test("refuses a group from another event", async () => {
    const { dependencies } = setup();
    await expect(
      unplaceGroupFn({ eventId: EVENT, travelGroupId: "tg-missing" }, dependencies),
    ).rejects.toThrow(/Групата за пътуване не е намерена/);
  });
});
