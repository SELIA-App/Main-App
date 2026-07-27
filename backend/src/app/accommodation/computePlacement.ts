import type {
  BusPlacementChange,
  ExistingBusAssignmentInput,
  HotelOccupancy,
  PlacementBusInput,
  PlacementChange,
  PlacementDiff,
  PlacementGroupInput,
  PlacementHotelInput,
  PlacementRunParams,
  PlacementSnapshot,
  UnplaceableGroup,
} from "../../core";

/**
 * The placement engine: a **pure** function from a snapshot + params to a
 * proposal. No I/O, no clock, no randomness — the same input always yields a
 * byte-identical diff, which is what makes a dry run trustworthy and a re-run
 * reviewable.
 *
 * Reimplements the legacy console tool (`HotelAllocator`/`BusAssignmentService`)
 * with its per-year hardcoding replaced by data. Behaviour kept: a group is the
 * atomic unit of hotel placement; groups sharing a coach land in the same hotel;
 * the largest groups are placed first; "no accommodation" people are excluded but
 * still counted in their group. Behaviour changed: nothing is hardcoded, nothing
 * is prompted, ordering is total, and a group that doesn't fit is *reported*
 * rather than silently split.
 *
 * Order of work matters: coaches are assigned first, because hotel cohesion is
 * defined in terms of which groups end up sharing a coach.
 *
 * See docs/accommodation-phase0.md for the decisions this encodes.
 */

/** A group reduced to the numbers placement reasons about. */
interface GroupFacts {
  group: PlacementGroupInput;
  /** Members needing a bed — the size that consumes hotel capacity. */
  size: number;
  /** Members needing a coach seat. */
  travellers: PlacementMemberRef[];
  /** Room assignments a hotel move would clear. */
  roomedMembers: number;
  /** No teacher/parent/chaperone travelling with them. */
  studentOnly: boolean;
}

interface PlacementMemberRef {
  registrationId: string;
  transportationType: string;
}

/**
 * Total ordering used everywhere a tie could otherwise be resolved by hash or
 * insertion order. Size descending reproduces the legacy "largest groups first"
 * fill; name then id make the result reproducible.
 */
function byPlacementPriority(a: GroupFacts, b: GroupFacts): number {
  if (a.size !== b.size) return b.size - a.size;
  const byName = a.group.name.localeCompare(b.group.name);
  if (byName !== 0) return byName;
  return a.group.travelGroupId.localeCompare(b.group.travelGroupId);
}

/** Hotels are filled in the admin's declared order; name/id break ties. */
function byFillOrder(a: PlacementHotelInput, b: PlacementHotelInput): number {
  if (a.position !== b.position) return a.position - b.position;
  const byName = a.hotelName.localeCompare(b.hotelName);
  if (byName !== 0) return byName;
  return a.eventHotelId.localeCompare(b.eventHotelId);
}

/** Coaches are filled in name order, so earlier ones fill before later ones. */
function byBusFillOrder(a: PlacementBusInput, b: PlacementBusInput): number {
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return a.busId.localeCompare(b.busId);
}

function isOrganizedTransport(value: string | null): boolean {
  return value !== null && value !== "personal";
}

/**
 * Roles that count as an adult accompanying the group. `participationRole` has
 * no `driver` value even though the legacy data and the hotel view both show
 * "Шофьор на групата" as its own role — a gap flagged in Phase 2, not papered
 * over here. Drivers registered as `chaperone` are counted correctly regardless.
 */
const ACCOMPANYING_ROLES = new Set(["teacher", "director", "parent", "chaperone"]);

function summarizeGroup(group: PlacementGroupInput): GroupFacts {
  let size = 0;
  let roomedMembers = 0;
  let hasAccompanyingAdult = false;
  const travellers: PlacementMemberRef[] = [];

  for (const member of group.members) {
    if (member.needsAccommodation) size += 1;
    // Counted regardless of `needsAccommodation`: someone who has since opted
    // out of accommodation still holds a room that has to be released.
    if (member.hasRoomAssignment) roomedMembers += 1;
    if (isOrganizedTransport(member.transportationType)) {
      travellers.push({
        registrationId: member.registrationId,
        transportationType: member.transportationType as string,
      });
    }
    if (ACCOMPANYING_ROLES.has(member.participationRole)) {
      hasAccompanyingAdult = true;
    }
  }

  // Deterministic seat order within a group.
  travellers.sort((a, b) => a.registrationId.localeCompare(b.registrationId));

  return {
    group,
    size,
    travellers,
    roomedMembers,
    studentOnly: group.members.length > 0 && !hasAccompanyingAdult,
  };
}

/** Minimal union-find over group ids, for "these groups share a coach". */
function createCohortIndex(): {
  union(a: string, b: string): void;
  find(id: string): string;
} {
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const seen = parent.get(id);
    if (seen === undefined || seen === id) {
      parent.set(id, id);
      return id;
    }
    const root = find(seen);
    parent.set(id, root);
    return root;
  };
  return {
    find,
    union(a: string, b: string) {
      const rootA = find(a);
      const rootB = find(b);
      if (rootA !== rootB) {
        // Keep the lexicographically smaller root so cohorts are stable.
        if (rootA < rootB) parent.set(rootB, rootA);
        else parent.set(rootA, rootB);
      }
    },
  };
}

interface BusOutcome {
  busChanges: BusPlacementChange[];
  busRemovals: string[];
  /** registrationId → busId, for every traveller with a seat after this run. */
  seatOf: Map<string, string>;
  unseated: string[];
}

/**
 * Seat travellers on coaches, group-first so a school travels together where
 * capacity allows. Existing manual/pinned assignments are honoured and consume
 * capacity before anything new is placed.
 */
function assignBuses(
  groups: GroupFacts[],
  buses: PlacementBusInput[],
  existing: ExistingBusAssignmentInput[],
  options: { enabled: boolean; resetPins: boolean },
): BusOutcome {
  const seatOf = new Map<string, string>();
  const busChanges: BusPlacementChange[] = [];
  const busRemovals: string[] = [];
  const unseated: string[] = [];

  const existingBySubject = new Map(
    existing.map((row) => [row.registrationId, row]),
  );

  // Anyone who no longer travels by coach releases their seat.
  const travellerIds = new Set(
    groups.flatMap((facts) => facts.travellers.map((t) => t.registrationId)),
  );
  for (const row of existing) {
    if (!travellerIds.has(row.registrationId)) busRemovals.push(row.registrationId);
  }
  busRemovals.sort((a, b) => a.localeCompare(b));

  if (!options.enabled) {
    // Buses untouched: keep what exists so hotel cohesion still sees cohorts.
    for (const row of existing) {
      if (travellerIds.has(row.registrationId)) {
        seatOf.set(row.registrationId, row.busId);
      }
    }
    return { busChanges, busRemovals: [], seatOf, unseated };
  }

  const remaining = new Map<string, number | null>(
    buses.map((bus) => [bus.busId, bus.capacity]),
  );
  const take = (busId: string, count: number): void => {
    const left = remaining.get(busId);
    if (left !== null && left !== undefined) remaining.set(busId, left - count);
  };
  const fits = (busId: string, count: number): boolean => {
    const left = remaining.get(busId);
    return left === null || left === undefined || left >= count;
  };

  // Pass 1: honour fixed seats (they consume capacity first).
  const fixedSubjects = new Set<string>();
  if (!options.resetPins) {
    for (const facts of [...groups].sort(byPlacementPriority)) {
      for (const traveller of facts.travellers) {
        const row = existingBySubject.get(traveller.registrationId);
        if (!row || !(row.source === "manual" || row.pinned)) continue;
        if (!remaining.has(row.busId)) continue; // coach was deleted
        seatOf.set(traveller.registrationId, row.busId);
        fixedSubjects.add(traveller.registrationId);
        take(row.busId, 1);
      }
    }
  }

  // Pass 2: seat the rest, whole groups together where possible.
  const orderedBuses = [...buses].sort(byBusFillOrder);

  for (const facts of [...groups].sort(byPlacementPriority)) {
    const pending = facts.travellers.filter(
      (t) => !fixedSubjects.has(t.registrationId),
    );
    if (pending.length === 0) continue;

    // Travellers are grouped by route: one coach serves one route.
    const byRoute = new Map<string, PlacementMemberRef[]>();
    for (const traveller of pending) {
      const list = byRoute.get(traveller.transportationType) ?? [];
      list.push(traveller);
      byRoute.set(traveller.transportationType, list);
    }

    for (const route of [...byRoute.keys()].sort()) {
      const riders = byRoute.get(route) as PlacementMemberRef[];
      const candidates = orderedBuses.filter(
        (bus) => bus.transportationType === route,
      );

      // Prefer one coach for the whole group (first that fits, in fill order).
      const wholeGroupBus = candidates.find((bus) => fits(bus.busId, riders.length));
      if (wholeGroupBus) {
        take(wholeGroupBus.busId, riders.length);
        for (const rider of riders) seatOf.set(rider.registrationId, wholeGroupBus.busId);
        recordBusChange(
          busChanges,
          facts,
          wholeGroupBus.busId,
          riders.map((r) => r.registrationId),
          existingBySubject,
        );
        continue;
      }

      // No single coach fits: split across coaches in fill order, and let the
      // caller see it via the crossBusGroups diagnostic.
      let index = 0;
      for (const bus of candidates) {
        if (index >= riders.length) break;
        const left = remaining.get(bus.busId);
        const room = left === null || left === undefined ? riders.length - index : left;
        if (room <= 0) continue;
        const slice = riders.slice(index, index + room);
        take(bus.busId, slice.length);
        for (const rider of slice) seatOf.set(rider.registrationId, bus.busId);
        recordBusChange(
          busChanges,
          facts,
          bus.busId,
          slice.map((r) => r.registrationId),
          existingBySubject,
        );
        index += slice.length;
      }
      for (const rider of riders.slice(index)) {
        unseated.push(rider.registrationId);
      }
    }
  }

  unseated.sort((a, b) => a.localeCompare(b));
  return { busChanges, busRemovals, seatOf, unseated };
}

/** Records a coach move, skipping riders already on that coach. */
function recordBusChange(
  into: BusPlacementChange[],
  facts: GroupFacts,
  toBusId: string,
  registrationIds: string[],
  existingBySubject: Map<string, ExistingBusAssignmentInput>,
): void {
  const moved = registrationIds.filter(
    (id) => existingBySubject.get(id)?.busId !== toBusId,
  );
  if (moved.length === 0) return;
  const fromBusIds = new Set(
    moved.map((id) => existingBySubject.get(id)?.busId).filter(Boolean),
  );
  into.push({
    travelGroupId: facts.group.travelGroupId,
    travelGroupName: facts.group.name,
    // A single "from" only makes sense when every mover came from the same coach.
    fromBusId: fromBusIds.size === 1 ? ([...fromBusIds][0] as string) : null,
    toBusId,
    registrationIds: moved,
  });
}

export function computePlacement(
  snapshot: PlacementSnapshot,
  params: PlacementRunParams,
): PlacementDiff {
  const resetPins = params.mode === "reset";
  const allFacts = snapshot.groups.map(summarizeGroup);
  const factsById = new Map(
    allFacts.map((facts) => [facts.group.travelGroupId, facts]),
  );

  // --- Coaches first: hotel cohesion is defined by who shares a coach. -----
  const buses = assignBuses(allFacts, snapshot.buses, snapshot.existingBusAssignments, {
    enabled: params.assignBuses,
    resetPins,
  });

  // --- Hotel placement ------------------------------------------------------
  const hotels = [...snapshot.hotels].sort(byFillOrder);
  const existingByGroup = new Map(
    snapshot.existingPlacements.map((row) => [row.travelGroupId, row]),
  );
  const validHotelIds = new Set(hotels.map((hotel) => hotel.eventHotelId));

  // Groups needing a bed at all. Others get no placement row (the UI's
  // "Без настаняване" bucket) — and lose one if they had it.
  const needsHotel = allFacts.filter((facts) => facts.size > 0);
  const hotelRemovals = allFacts
    .filter(
      (facts) => facts.size === 0 && existingByGroup.has(facts.group.travelGroupId),
    )
    .map((facts) => ({
      travelGroupId: facts.group.travelGroupId,
      travelGroupName: facts.group.name,
      clearedRoomAssignments: facts.roomedMembers,
    }))
    .sort((a, b) => a.travelGroupId.localeCompare(b.travelGroupId));

  // Fixed = operator-owned placements. They are input, not output: they stay put
  // and still consume capacity. `reset` mode drops this protection.
  const fixed = new Map<string, string>();
  if (!resetPins) {
    for (const facts of needsHotel) {
      const row = existingByGroup.get(facts.group.travelGroupId);
      if (!row || !(row.source === "manual" || row.pinned)) continue;
      if (!validHotelIds.has(row.eventHotelId)) continue; // hotel was removed
      fixed.set(facts.group.travelGroupId, row.eventHotelId);
    }
  }

  const occupancy = new Map<string, number>(
    hotels.map((hotel) => [hotel.eventHotelId, 0]),
  );
  const occupancyBefore = new Map<string, number>(
    hotels.map((hotel) => [hotel.eventHotelId, 0]),
  );
  for (const facts of needsHotel) {
    const row = existingByGroup.get(facts.group.travelGroupId);
    if (row && occupancyBefore.has(row.eventHotelId)) {
      occupancyBefore.set(
        row.eventHotelId,
        (occupancyBefore.get(row.eventHotelId) as number) + facts.size,
      );
    }
  }
  for (const [groupId, hotelId] of fixed) {
    const facts = factsById.get(groupId) as GroupFacts;
    occupancy.set(hotelId, (occupancy.get(hotelId) as number) + facts.size);
  }

  // Cohorts: groups sharing a coach must share a hotel (the coach makes one
  // drop-off). With cohesion off, every group is its own cohort.
  const cohortIndex = createCohortIndex();
  if (params.respectBusCohesion) {
    const groupsOnBus = new Map<string, string[]>();
    for (const facts of needsHotel) {
      const busIds = new Set(
        facts.travellers
          .map((t) => buses.seatOf.get(t.registrationId))
          .filter((id): id is string => Boolean(id)),
      );
      for (const busId of busIds) {
        const list = groupsOnBus.get(busId) ?? [];
        list.push(facts.group.travelGroupId);
        groupsOnBus.set(busId, list);
      }
    }
    for (const groupIds of groupsOnBus.values()) {
      for (let i = 1; i < groupIds.length; i += 1) {
        cohortIndex.union(groupIds[0] as string, groupIds[i] as string);
      }
    }
  }

  const assignable = needsHotel.filter(
    (facts) => !fixed.has(facts.group.travelGroupId),
  );
  const cohorts = new Map<string, GroupFacts[]>();
  for (const facts of [...assignable].sort(byPlacementPriority)) {
    const root = params.respectBusCohesion
      ? cohortIndex.find(facts.group.travelGroupId)
      : facts.group.travelGroupId;
    const list = cohorts.get(root) ?? [];
    list.push(facts);
    cohorts.set(root, list);
  }

  // A cohort that already contains a fixed group must follow it there.
  const cohortTarget = new Map<string, string>();
  if (params.respectBusCohesion) {
    for (const [groupId, hotelId] of [...fixed].sort((a, b) =>
      a[0].localeCompare(b[0]),
    )) {
      const root = cohortIndex.find(groupId);
      if (!cohortTarget.has(root)) cohortTarget.set(root, hotelId);
    }
  }

  const ordered = [...cohorts.entries()].sort((a, b) => {
    const sizeA = a[1].reduce((sum, facts) => sum + facts.size, 0);
    const sizeB = b[1].reduce((sum, facts) => sum + facts.size, 0);
    if (sizeA !== sizeB) return sizeB - sizeA;
    return byPlacementPriority(a[1][0] as GroupFacts, b[1][0] as GroupFacts);
  });

  const placed = new Map<string, string>();
  const unplaceableGroups: UnplaceableGroup[] = [];

  const fitsHotel = (hotelId: string, size: number): boolean => {
    const hotel = hotels.find((h) => h.eventHotelId === hotelId);
    if (!hotel) return false;
    if (hotel.capacity === null) return true;
    return (occupancy.get(hotelId) as number) + size <= hotel.capacity;
  };

  for (const [root, cohort] of ordered) {
    const size = cohort.reduce((sum, facts) => sum + facts.size, 0);
    const preferred = cohortTarget.get(root);

    // Follow the cohort's fixed hotel when there's room…
    let target =
      preferred && fitsHotel(preferred, size) ? preferred : undefined;
    // …otherwise the first hotel in fill order with room for the whole cohort.
    if (!target) {
      target = hotels.find((hotel) => fitsHotel(hotel.eventHotelId, size))
        ?.eventHotelId;
    }

    if (!target) {
      const reason =
        cohort.length > 1
          ? `Bus cohort of ${size} does not fit any hotel's remaining capacity`
          : `Group of ${size} does not fit any hotel's remaining capacity`;
      for (const facts of cohort) {
        unplaceableGroups.push({
          travelGroupId: facts.group.travelGroupId,
          travelGroupName: facts.group.name,
          size: facts.size,
          reason,
        });
      }
      continue;
    }

    occupancy.set(target, (occupancy.get(target) as number) + size);
    for (const facts of cohort) placed.set(facts.group.travelGroupId, target);
  }

  unplaceableGroups.sort(
    (a, b) =>
      b.size - a.size ||
      a.travelGroupName.localeCompare(b.travelGroupName) ||
      a.travelGroupId.localeCompare(b.travelGroupId),
  );

  // --- Diff -----------------------------------------------------------------
  const hotelChanges: PlacementChange[] = [];
  let groupsUnchanged = 0;
  let roomAssignmentsCleared = hotelRemovals.reduce(
    (sum, row) => sum + row.clearedRoomAssignments,
    0,
  );

  for (const facts of [...needsHotel].sort(byPlacementPriority)) {
    const groupId = facts.group.travelGroupId;
    const target = placed.get(groupId);
    if (!target) continue; // fixed, or unplaceable
    const from = existingByGroup.get(groupId)?.eventHotelId ?? null;
    if (from === target) {
      groupsUnchanged += 1;
      continue;
    }
    // Rooms live in the hotel being left, so a move invalidates them.
    const cleared = from === null ? 0 : facts.roomedMembers;
    roomAssignmentsCleared += cleared;
    hotelChanges.push({
      travelGroupId: groupId,
      travelGroupName: facts.group.name,
      size: facts.size,
      fromEventHotelId: from,
      toEventHotelId: target,
      clearedRoomAssignments: cleared,
    });
  }

  const hotelOccupancy: HotelOccupancy[] = hotels.map((hotel) => ({
    eventHotelId: hotel.eventHotelId,
    hotelName: hotel.hotelName,
    capacity: hotel.capacity,
    before: occupancyBefore.get(hotel.eventHotelId) ?? 0,
    after: occupancy.get(hotel.eventHotelId) ?? 0,
  }));

  // Every group, not just the ones needing a hotel: a group can travel by coach
  // and still arrange its own accommodation.
  const crossBusGroups = allFacts
    .map((facts) => {
      const busIds = [
        ...new Set(
          facts.travellers
            .map((t) => buses.seatOf.get(t.registrationId))
            .filter((id): id is string => Boolean(id)),
        ),
      ].sort((a, b) => a.localeCompare(b));
      return {
        travelGroupId: facts.group.travelGroupId,
        travelGroupName: facts.group.name,
        busIds,
      };
    })
    .filter((entry) => entry.busIds.length > 1)
    .sort((a, b) => a.travelGroupId.localeCompare(b.travelGroupId));

  const studentOnlyGroups = allFacts
    .filter((facts) => facts.studentOnly)
    .map((facts) => ({
      travelGroupId: facts.group.travelGroupId,
      travelGroupName: facts.group.name,
      size: facts.size,
    }))
    .sort(
      (a, b) =>
        b.size - a.size ||
        a.travelGroupName.localeCompare(b.travelGroupName) ||
        a.travelGroupId.localeCompare(b.travelGroupId),
    );

  return {
    hotelChanges,
    hotelRemovals,
    unplaceableGroups,
    hotelOccupancy,
    busChanges: buses.busChanges.sort(
      (a, b) =>
        a.travelGroupId.localeCompare(b.travelGroupId) ||
        a.toBusId.localeCompare(b.toBusId),
    ),
    busRemovals: buses.busRemovals,
    diagnostics: {
      studentOnlyGroups,
      crossBusGroups,
      unseatedRegistrationIds: buses.unseated,
    },
    summary: {
      groupsPlaced: hotelChanges.filter((c) => c.fromEventHotelId === null).length,
      groupsMoved: hotelChanges.filter((c) => c.fromEventHotelId !== null).length,
      groupsUnchanged,
      groupsPinned: fixed.size,
      roomAssignmentsCleared,
    },
  };
}
