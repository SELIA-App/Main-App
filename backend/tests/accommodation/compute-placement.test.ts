import { describe, expect, test } from "bun:test";
import { computePlacement } from "../../src/app/accommodation/computePlacement";
import {
  placementRunParamsSchema,
  type ExistingBusAssignmentInput,
  type ParticipationRole,
  type PlacementBusInput,
  type PlacementGroupInput,
  type PlacementHotelInput,
  type PlacementMember,
  type PlacementRunParams,
  type PlacementSnapshot,
  type TransportationType,
} from "../../src/core";

/**
 * Reference cases for the placement engine, derived from the legacy console
 * tool's observable behaviour (ConsoleApp1: HotelAllocator + BusAssignmentService)
 * plus the Phase-0 decisions that changed it deliberately.
 */

const params = (overrides: Partial<PlacementRunParams> = {}): PlacementRunParams =>
  placementRunParamsSchema.parse(overrides);

let seq = 0;
const member = (opts: Partial<PlacementMember> = {}): PlacementMember => {
  seq += 1;
  return {
    registrationId: opts.registrationId ?? `r${String(seq).padStart(3, "0")}`,
    participationRole: opts.participationRole ?? ("student" as ParticipationRole),
    needsAccommodation: opts.needsAccommodation ?? true,
    transportationType: opts.transportationType ?? null,
    hasRoomAssignment: opts.hasRoomAssignment ?? false,
  };
};

/** A group of `size` students, all needing a bed, plus one teacher by default. */
const group = (
  travelGroupId: string,
  size: number,
  opts: {
    name?: string;
    transportationType?: TransportationType | null;
    needsAccommodation?: boolean;
    roomed?: number;
    withTeacher?: boolean;
  } = {},
): PlacementGroupInput => {
  const members: PlacementMember[] = [];
  for (let i = 0; i < size; i += 1) {
    members.push(
      member({
        registrationId: `${travelGroupId}-m${i}`,
        transportationType: opts.transportationType ?? null,
        needsAccommodation: opts.needsAccommodation ?? true,
        hasRoomAssignment: i < (opts.roomed ?? 0),
      }),
    );
  }
  if (opts.withTeacher) {
    members.push(
      member({
        registrationId: `${travelGroupId}-teacher`,
        participationRole: "teacher" as ParticipationRole,
        transportationType: opts.transportationType ?? null,
        needsAccommodation: false,
      }),
    );
  }
  return { travelGroupId, name: opts.name ?? travelGroupId.toUpperCase(), members };
};

const hotel = (
  eventHotelId: string,
  capacity: number | null,
  position = 0,
): PlacementHotelInput => ({
  eventHotelId,
  hotelName: eventHotelId.toUpperCase(),
  capacity,
  position,
});

const bus = (
  busId: string,
  capacity: number | null,
  transportationType: TransportationType = "organized_sofia",
): PlacementBusInput => ({
  busId,
  name: busId.toUpperCase(),
  capacity,
  transportationType,
});

const snapshot = (parts: Partial<PlacementSnapshot> = {}): PlacementSnapshot => ({
  hotels: parts.hotels ?? [],
  groups: parts.groups ?? [],
  buses: parts.buses ?? [],
  existingPlacements: parts.existingPlacements ?? [],
  existingBusAssignments: parts.existingBusAssignments ?? [],
});

/** groupId → target hotel, for terse assertions. */
const placementMap = (diff: ReturnType<typeof computePlacement>) =>
  Object.fromEntries(
    diff.hotelChanges.map((change) => [
      change.travelGroupId,
      change.toEventHotelId,
    ]),
  );

describe("computePlacement — hotels", () => {
  test("places the largest groups first and never exceeds capacity", () => {
    // Legacy Stage 3: largest-first greedy fill, so big groups aren't stranded.
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 15, 0), hotel("b", null, 1)],
        groups: [group("g1", 5), group("g2", 10), group("g3", 3)],
      }),
      params(),
    );

    expect(placementMap(diff)).toEqual({ g1: "a", g2: "a", g3: "b" });
    const a = diff.hotelOccupancy.find((h) => h.eventHotelId === "a");
    expect(a).toMatchObject({ before: 0, after: 15, capacity: 15 });
  });

  test("fills hotels in the admin's declared position order", () => {
    const diff = computePlacement(
      snapshot({
        // "b" is declared first despite the later id.
        hotels: [hotel("a", 10, 1), hotel("b", 10, 0)],
        groups: [group("g1", 4)],
      }),
      params(),
    );
    expect(placementMap(diff)).toEqual({ g1: "b" });
  });

  test("reports a group that fits nowhere instead of splitting it", () => {
    // Phase-0 Q2: never split silently.
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 10), hotel("b", 5)],
        groups: [group("g1", 20)],
      }),
      params(),
    );

    expect(diff.hotelChanges).toEqual([]);
    expect(diff.unplaceableGroups).toHaveLength(1);
    expect(diff.unplaceableGroups[0]).toMatchObject({
      travelGroupId: "g1",
      size: 20,
    });
    expect(diff.unplaceableGroups[0]?.reason).toContain("Група от 20 души");
  });

  test("a null capacity is unbounded", () => {
    const diff = computePlacement(
      snapshot({ hotels: [hotel("a", null)], groups: [group("g1", 500)] }),
      params(),
    );
    expect(placementMap(diff)).toEqual({ g1: "a" });
    expect(diff.unplaceableGroups).toEqual([]);
  });

  test("only members needing a bed count toward capacity", () => {
    // "БЕЗ настаняване" people stay in the group but consume no bed.
    const mixed: PlacementGroupInput = {
      travelGroupId: "g1",
      name: "G1",
      members: [
        member({ needsAccommodation: true }),
        member({ needsAccommodation: true }),
        member({ needsAccommodation: false }),
        member({ needsAccommodation: false }),
      ],
    };
    const diff = computePlacement(
      snapshot({ hotels: [hotel("a", 2)], groups: [mixed] }),
      params(),
    );
    expect(placementMap(diff)).toEqual({ g1: "a" });
    expect(diff.hotelChanges[0]?.size).toBe(2);
  });

  test("a group needing no beds at all is not placed, and loses a stale placement", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 100)],
        groups: [
          group("g1", 3, { needsAccommodation: false, roomed: 2 }),
          group("g2", 4),
        ],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "a", source: "algorithm", pinned: false },
        ],
      }),
      params(),
    );

    expect(placementMap(diff)).toEqual({ g2: "a" });
    expect(diff.hotelRemovals).toEqual([
      { travelGroupId: "g1", travelGroupName: "G1", clearedRoomAssignments: 2 },
    ]);
    expect(diff.summary.roomAssignmentsCleared).toBe(2);
  });
});

describe("computePlacement — re-runs and manual overrides", () => {
  test("manual placements are fixed input and still consume capacity", () => {
    // Phase-0 Q8: incremental keeps operator decisions, and they occupy beds.
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 10, 0), hotel("b", null, 1)],
        groups: [group("g1", 8), group("g2", 5)],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "a", source: "manual", pinned: true },
        ],
      }),
      params(),
    );

    // g1 is untouched; g2 can't fit the remaining 2 beds in "a".
    expect(placementMap(diff)).toEqual({ g2: "b" });
    expect(diff.summary.groupsPinned).toBe(1);
    expect(diff.hotelOccupancy.find((h) => h.eventHotelId === "a")?.after).toBe(8);
  });

  test("an unpinned algorithm placement is free to move", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", null, 0)],
        groups: [group("g1", 4)],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "b", source: "algorithm", pinned: false },
        ],
      }),
      params(),
    );
    expect(diff.hotelChanges[0]).toMatchObject({
      fromEventHotelId: "b",
      toEventHotelId: "a",
    });
    expect(diff.summary.groupsMoved).toBe(1);
    expect(diff.summary.groupsPlaced).toBe(0);
  });

  test("reset mode re-places even pinned groups", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 10, 0), hotel("b", null, 1)],
        groups: [group("g1", 8), group("g2", 5)],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "b", source: "manual", pinned: true },
        ],
      }),
      params({ mode: "reset" }),
    );

    expect(diff.summary.groupsPinned).toBe(0);
    // Largest first: g1 (8) takes "a", g2 (5) overflows to "b".
    expect(placementMap(diff)).toEqual({ g1: "a", g2: "b" });
  });

  test("an unchanged placement is counted, not re-emitted as a change", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", null)],
        groups: [group("g1", 4)],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "a", source: "algorithm", pinned: false },
        ],
      }),
      params(),
    );
    expect(diff.hotelChanges).toEqual([]);
    expect(diff.summary.groupsUnchanged).toBe(1);
    expect(diff.hotelOccupancy[0]).toMatchObject({ before: 4, after: 4 });
  });

  test("a move clears the movers' room assignments; a first placement does not", () => {
    // Phase-0 Q9: rooms belong to the hotel being left.
    const moved = computePlacement(
      snapshot({
        hotels: [hotel("a", null, 0)],
        groups: [group("g1", 5, { roomed: 3 })],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "b", source: "algorithm", pinned: false },
        ],
      }),
      params(),
    );
    expect(moved.hotelChanges[0]?.clearedRoomAssignments).toBe(3);
    expect(moved.summary.roomAssignmentsCleared).toBe(3);

    const fresh = computePlacement(
      snapshot({
        hotels: [hotel("a", null)],
        groups: [group("g1", 5, { roomed: 3 })],
      }),
      params(),
    );
    expect(fresh.hotelChanges[0]?.clearedRoomAssignments).toBe(0);
    expect(fresh.summary.roomAssignmentsCleared).toBe(0);
  });

  test("a placement pointing at a removed hotel is not treated as fixed", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", null)],
        groups: [group("g1", 4)],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "gone", source: "manual", pinned: true },
        ],
      }),
      params(),
    );
    expect(placementMap(diff)).toEqual({ g1: "a" });
    expect(diff.summary.groupsPinned).toBe(0);
  });
});

describe("computePlacement — bus cohesion", () => {
  test("groups sharing a coach are placed in the same hotel", () => {
    // Legacy Stage 2: the coach makes one drop-off.
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 5, 0), hotel("b", null, 1)],
        groups: [
          group("g1", 5, { transportationType: "organized_sofia" }),
          group("g2", 5, { transportationType: "organized_sofia" }),
        ],
        buses: [bus("x", 100)],
      }),
      params(),
    );

    // The cohort of 10 doesn't fit "a" (5), so both go to "b" together.
    expect(placementMap(diff)).toEqual({ g1: "b", g2: "b" });
  });

  test("with cohesion off the same groups may be separated", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 5, 0), hotel("b", null, 1)],
        groups: [
          group("g1", 5, { transportationType: "organized_sofia" }),
          group("g2", 5, { transportationType: "organized_sofia" }),
        ],
        buses: [bus("x", 100)],
      }),
      params({ respectBusCohesion: false }),
    );

    const map = placementMap(diff);
    expect(new Set(Object.values(map))).toEqual(new Set(["a", "b"]));
  });

  test("a cohort follows a pinned member group's hotel", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", null, 0), hotel("b", null, 1)],
        groups: [
          group("g1", 4, { transportationType: "organized_sofia" }),
          group("g2", 4, { transportationType: "organized_sofia" }),
        ],
        buses: [bus("x", 100)],
        existingPlacements: [
          { travelGroupId: "g1", eventHotelId: "b", source: "manual", pinned: true },
        ],
      }),
      params(),
    );

    // "a" is first in fill order, but g2 must follow its pinned cohort-mate.
    expect(placementMap(diff)).toEqual({ g2: "b" });
  });

  test("an unfittable cohort is reported as unplaceable, naming the cohort", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 6)],
        groups: [
          group("g1", 5, { transportationType: "organized_sofia" }),
          group("g2", 5, { transportationType: "organized_sofia" }),
        ],
        buses: [bus("x", 100)],
      }),
      params(),
    );

    expect(diff.hotelChanges).toEqual([]);
    expect(diff.unplaceableGroups.map((u) => u.travelGroupId).sort()).toEqual([
      "g1",
      "g2",
    ]);
    expect(diff.unplaceableGroups[0]?.reason).toContain("Автобусна група от 10 души");
  });
});

describe("computePlacement — coaches", () => {
  test("keeps a group together on one coach", () => {
    const diff = computePlacement(
      snapshot({
        groups: [group("g1", 4, { transportationType: "organized_sofia" })],
        buses: [bus("x", 10), bus("y", 10)],
      }),
      params(),
    );

    expect(diff.busChanges).toHaveLength(1);
    expect(diff.busChanges[0]).toMatchObject({ toBusId: "x", fromBusId: null });
    expect(diff.busChanges[0]?.registrationIds).toHaveLength(4);
    expect(diff.diagnostics.crossBusGroups).toEqual([]);
  });

  test("splits across coaches only when no single one fits, and flags it", () => {
    const diff = computePlacement(
      snapshot({
        groups: [group("g1", 5, { transportationType: "organized_sofia" })],
        buses: [bus("x", 3), bus("y", 3)],
      }),
      params(),
    );

    expect(diff.busChanges.map((c) => c.registrationIds.length)).toEqual([3, 2]);
    expect(diff.diagnostics.crossBusGroups).toEqual([
      { travelGroupId: "g1", travelGroupName: "G1", busIds: ["x", "y"] },
    ]);
    expect(diff.diagnostics.unseatedRegistrationIds).toEqual([]);
  });

  test("reports travellers no coach can seat", () => {
    const diff = computePlacement(
      snapshot({
        groups: [group("g1", 5, { transportationType: "organized_sofia" })],
        buses: [bus("x", 2)],
      }),
      params(),
    );
    expect(diff.diagnostics.unseatedRegistrationIds).toHaveLength(3);
  });

  test("matches coaches to the route the participant chose", () => {
    const diff = computePlacement(
      snapshot({
        groups: [group("g1", 3, { transportationType: "organized_plovdiv" })],
        buses: [bus("x", 50, "organized_sofia"), bus("y", 50, "organized_plovdiv")],
      }),
      params(),
    );
    expect(diff.busChanges).toHaveLength(1);
    expect(diff.busChanges[0]?.toBusId).toBe("y");
  });

  test("personal transport needs no seat", () => {
    const diff = computePlacement(
      snapshot({
        groups: [group("g1", 4, { transportationType: "personal" })],
        buses: [bus("x", 50)],
      }),
      params(),
    );
    expect(diff.busChanges).toEqual([]);
    expect(diff.diagnostics.unseatedRegistrationIds).toEqual([]);
  });

  test("pinned seats are honoured and consume capacity first", () => {
    const pinned: ExistingBusAssignmentInput = {
      registrationId: "g1-m0",
      busId: "y",
      source: "manual",
      pinned: true,
    };
    const diff = computePlacement(
      snapshot({
        groups: [group("g1", 3, { transportationType: "organized_sofia" })],
        buses: [bus("x", 50), bus("y", 50)],
        existingBusAssignments: [pinned],
      }),
      params(),
    );

    // The pinned rider stays on "y"; the other two go together on "x".
    const moved = diff.busChanges.flatMap((c) => c.registrationIds);
    expect(moved).not.toContain("g1-m0");
    expect(moved).toHaveLength(2);
    expect(diff.diagnostics.crossBusGroups[0]?.busIds).toEqual(["x", "y"]);
  });

  test("releases the seat of someone who switched to personal transport", () => {
    const diff = computePlacement(
      snapshot({
        groups: [group("g1", 2, { transportationType: "personal" })],
        buses: [bus("x", 50)],
        existingBusAssignments: [
          { registrationId: "g1-m0", busId: "x", source: "algorithm", pinned: false },
        ],
      }),
      params(),
    );
    expect(diff.busRemovals).toEqual(["g1-m0"]);
  });

  test("assignBuses=false leaves coaches alone but still sees cohorts", () => {
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", 5, 0), hotel("b", null, 1)],
        groups: [
          group("g1", 5, { transportationType: "organized_sofia" }),
          group("g2", 5, { transportationType: "organized_sofia" }),
        ],
        buses: [bus("x", 100)],
        existingBusAssignments: [
          { registrationId: "g1-m0", busId: "x", source: "algorithm", pinned: false },
          { registrationId: "g2-m0", busId: "x", source: "algorithm", pinned: false },
        ],
      }),
      params({ assignBuses: false }),
    );

    expect(diff.busChanges).toEqual([]);
    expect(diff.busRemovals).toEqual([]);
    // Cohesion still applied from the existing seats.
    expect(placementMap(diff)).toEqual({ g1: "b", g2: "b" });
  });
});

describe("computePlacement — diagnostics and determinism", () => {
  test("flags groups travelling with no accompanying adult", () => {
    // Legacy printed exactly this list for the organizers.
    const diff = computePlacement(
      snapshot({
        hotels: [hotel("a", null)],
        groups: [group("g1", 4), group("g2", 3, { withTeacher: true })],
      }),
      params(),
    );

    expect(diff.diagnostics.studentOnlyGroups).toEqual([
      { travelGroupId: "g1", travelGroupName: "G1", size: 4 },
    ]);
  });

  test("is deterministic: input order does not change the result", () => {
    const hotels = [hotel("a", 12, 0), hotel("b", 12, 1), hotel("c", null, 2)];
    const groups = [
      group("g1", 7, { transportationType: "organized_sofia" }),
      group("g2", 5, { transportationType: "organized_plovdiv" }),
      group("g3", 5),
      group("g4", 9),
      group("g5", 5, { transportationType: "organized_sofia" }),
    ];
    const buses = [bus("x", 8), bus("y", 8, "organized_plovdiv")];

    const forward = computePlacement(snapshot({ hotels, groups, buses }), params());
    const reversed = computePlacement(
      snapshot({
        hotels: [...hotels].reverse(),
        groups: [...groups].reverse(),
        buses: [...buses].reverse(),
      }),
      params(),
    );

    expect(reversed).toEqual(forward);
  });

  test("re-running over its own committed result is a no-op", () => {
    // The property that makes a re-run safe: converged input → empty diff.
    const hotels = [hotel("a", 12, 0), hotel("b", null, 1)];
    const groups = [group("g1", 7), group("g2", 5), group("g3", 6)];

    const first = computePlacement(snapshot({ hotels, groups }), params());
    const committed = first.hotelChanges.map((change) => ({
      travelGroupId: change.travelGroupId,
      eventHotelId: change.toEventHotelId,
      source: "algorithm" as const,
      pinned: false,
    }));

    const second = computePlacement(
      snapshot({ hotels, groups, existingPlacements: committed }),
      params(),
    );

    expect(second.hotelChanges).toEqual([]);
    expect(second.hotelRemovals).toEqual([]);
    expect(second.summary.groupsUnchanged).toBe(groups.length);
  });
});
