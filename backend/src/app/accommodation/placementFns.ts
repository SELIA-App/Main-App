import {
  DomainError,
  type BusAssignmentRepository,
  type BusRepository,
  type EventHotelRepository,
  type GroupPlacement,
  type GroupPlacementRepository,
  type HotelRepository,
  type PlacementDiff,
  type PlacementRun,
  type PlacementRunParams,
  type PlacementRunRepository,
  type PlacementSnapshot,
  type RegistrationRepository,
  type RoomAssignmentRepository,
  type RoomRepository,
  type SchoolRepository,
  type TravelGroupOverrideRepository,
  type TravelGroupRepository,
} from "../../core";
import { computePlacement } from "./computePlacement";
import {
  listTravelGroupsFn,
  RegistrationNotInEventError,
  TravelGroupNotFoundError,
} from "./travelGroupFns";

/** A run that doesn't exist, or belongs to a different event. */
export class PlacementRunNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Разпределението не е намерено") {
    super(message);
  }
}

/** Committing or discarding anything other than a live proposal. */
export class PlacementRunNotProposedError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Разпределението вече не е предложение и не може да бъде променено") {
    super(message);
  }
}

/** Moving a group to a hotel that isn't part of this event. */
export class EventHotelNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Хотелът не е добавен към това състезание") {
    super(message);
  }
}

interface SnapshotDeps {
  registrationRepository: RegistrationRepository;
  schoolRepository: SchoolRepository;
  travelGroupRepository: TravelGroupRepository;
  travelGroupOverrideRepository: TravelGroupOverrideRepository;
  eventHotelRepository: EventHotelRepository;
  hotelRepository: HotelRepository;
  roomRepository: RoomRepository;
  roomAssignmentRepository: RoomAssignmentRepository;
  groupPlacementRepository: GroupPlacementRepository;
  busRepository: BusRepository;
  busAssignmentRepository: BusAssignmentRepository;
}

type RunDeps = SnapshotDeps & { placementRunRepository: PlacementRunRepository };

/**
 * Reads everything the engine needs for one event into memory. Kept separate
 * from `computePlacement` so the engine stays pure and the I/O stays testable in
 * isolation.
 */
export async function buildPlacementSnapshotFn(
  payload: { eventId: string },
  dependencies: SnapshotDeps,
): Promise<PlacementSnapshot> {
  const { eventId } = payload;

  const groupsWithMembers = await listTravelGroupsFn({ eventId }, dependencies);
  const registrationIds = groupsWithMembers.flatMap((entry) =>
    entry.members.map((member) => member.id),
  );

  const [eventHotels, hotels, placements, buses, busAssignments, roomAssignments] =
    await Promise.all([
      dependencies.eventHotelRepository.listByEvent(eventId),
      dependencies.hotelRepository.listAll(),
      dependencies.groupPlacementRepository.listByEvent(eventId),
      dependencies.busRepository.listByEvent(eventId),
      dependencies.busAssignmentRepository.listByEvent(eventId),
      dependencies.roomAssignmentRepository.listByRegistrations(registrationIds),
    ]);

  const hotelNameById = new Map(hotels.map((hotel) => [hotel.id, hotel.name]));
  const roomedRegistrations = new Set(
    roomAssignments.map((assignment) => assignment.registrationId),
  );

  return {
    hotels: eventHotels.map((eventHotel) => ({
      eventHotelId: eventHotel.id,
      hotelName: hotelNameById.get(eventHotel.hotelId) ?? eventHotel.hotelId,
      capacity: eventHotel.capacity,
      position: eventHotel.position,
    })),
    groups: groupsWithMembers.map((entry) => ({
      travelGroupId: entry.group.id,
      name: entry.group.name,
      members: entry.members.map((member) => ({
        registrationId: member.id,
        participationRole: member.participationRole,
        // Only "organized" means we owe them a bed; "personal"/null is the
        // legacy "БЕЗ настаняване".
        needsAccommodation: member.accommodationType === "organized",
        transportationType: member.transportationType,
        hasRoomAssignment: roomedRegistrations.has(member.id),
      })),
    })),
    buses: buses.map((bus) => ({
      busId: bus.id,
      name: bus.name,
      capacity: bus.capacity,
      transportationType: bus.transportationType,
    })),
    existingPlacements: placements.map((placement) => ({
      travelGroupId: placement.travelGroupId,
      eventHotelId: placement.eventHotelId,
      source: placement.source,
      pinned: placement.pinned,
    })),
    existingBusAssignments: busAssignments.map((assignment) => ({
      registrationId: assignment.registrationId,
      busId: assignment.busId,
      source: assignment.source,
      pinned: assignment.pinned,
    })),
  };
}

/**
 * A **dry run**: computes a proposal and stores it as `proposed`, writing no
 * placements. Nothing changes until {@link commitPlacementRunFn}. This is the
 * whole reason a re-run is safe to trigger — the operator sees the diff
 * (including how many room assignments a move would clear) before agreeing.
 */
export async function startPlacementRunFn(
  payload: {
    eventId: string;
    params: PlacementRunParams;
    createdBy: string | null;
  },
  dependencies: RunDeps,
): Promise<PlacementRun> {
  const snapshot = await buildPlacementSnapshotFn(
    { eventId: payload.eventId },
    dependencies,
  );
  const diff = computePlacement(snapshot, payload.params);

  return dependencies.placementRunRepository.create({
    eventId: payload.eventId,
    status: "proposed",
    mode: payload.params.mode,
    params: payload.params,
    diff,
  createdBy: payload.createdBy,
  });
}

/** Re-computes a proposal without storing it — for a "preview" that leaves no trace. */
export async function previewPlacementFn(
  payload: { eventId: string; params: PlacementRunParams },
  dependencies: SnapshotDeps,
): Promise<PlacementDiff> {
  const snapshot = await buildPlacementSnapshotFn(
    { eventId: payload.eventId },
    dependencies,
  );
  return computePlacement(snapshot, payload.params);
}

async function loadProposedRun(
  eventId: string,
  runId: string,
  dependencies: { placementRunRepository: PlacementRunRepository },
): Promise<PlacementRun> {
  const run = await dependencies.placementRunRepository.get(runId);
  if (!run || run.eventId !== eventId) throw new PlacementRunNotFoundError();
  if (run.status !== "proposed") throw new PlacementRunNotProposedError();
  return run;
}

/**
 * Applies a stored proposal **verbatim** — what the operator approved is exactly
 * what gets written, rather than a fresh computation that might differ because
 * registrations changed in between.
 *
 * Must run inside `unitOfWork.run` (the route does this): it writes placements,
 * bus assignments and room deletions, and marks the run committed, all of which
 * have to land together.
 */
export async function commitPlacementRunFn(
  payload: { eventId: string; runId: string; committedAt: Date },
  dependencies: RunDeps,
): Promise<{ run: PlacementRun; applied: PlacementDiff }> {
  const run = await loadProposedRun(
    payload.eventId,
    payload.runId,
    dependencies,
  );
  const diff = run.diff;
  if (!diff) throw new PlacementRunNotProposedError("Разпределението няма предложение");

  // Membership is resolved ONCE for the whole commit: doing it per changed group
  // would re-read the entire event dozens of times inside the transaction.
  const groups = await listTravelGroupsFn(
    { eventId: payload.eventId },
    dependencies,
  );
  const memberIdsByGroup = new Map(
    groups.map((entry) => [
      entry.group.id,
      entry.members.map((member) => member.id),
    ]),
  );
  const releaseRooms = (travelGroupId: string): Promise<void> =>
    dependencies.roomAssignmentRepository.deleteByRegistrations(
      memberIdsByGroup.get(travelGroupId) ?? [],
    );

  // Hotel moves. Rooms belong to the hotel being left, so a move releases them.
  for (const change of diff.hotelChanges) {
    if (change.fromEventHotelId !== null) {
      await releaseRooms(change.travelGroupId);
    }
    await dependencies.groupPlacementRepository.place({
      eventId: payload.eventId,
      travelGroupId: change.travelGroupId,
      eventHotelId: change.toEventHotelId,
      source: "algorithm",
      pinned: false,
      runId: run.id,
    });
  }

  // Groups that no longer need a hotel at all.
  for (const removal of diff.hotelRemovals) {
    await releaseRooms(removal.travelGroupId);
    await dependencies.groupPlacementRepository.deleteByTravelGroup(
      removal.travelGroupId,
    );
  }

  // Coach moves and released seats.
  for (const change of diff.busChanges) {
    for (const registrationId of change.registrationIds) {
      await dependencies.busAssignmentRepository.assign({
        eventId: payload.eventId,
        registrationId,
        busId: change.toBusId,
        source: "algorithm",
        pinned: false,
        runId: run.id,
      });
    }
  }
  await dependencies.busAssignmentRepository.deleteByRegistrations(
    diff.busRemovals,
  );

  const committed = await dependencies.placementRunRepository.update(run.id, {
    status: "committed",
    committedAt: payload.committedAt,
  });

  return { run: committed ?? run, applied: diff };
}

/**
 * Frees every room held by one group's members. Only for the single-group paths
 * (a manual move); the commit path resolves membership once and releases inline.
 */
async function releaseGroupRooms(
  travelGroupId: string,
  eventId: string,
  dependencies: SnapshotDeps,
): Promise<void> {
  const groups = await listTravelGroupsFn({ eventId }, dependencies);
  const entry = groups.find((row) => row.group.id === travelGroupId);
  if (!entry) return;
  await dependencies.roomAssignmentRepository.deleteByRegistrations(
    entry.members.map((member) => member.id),
  );
}

/** Throws the proposal away, leaving placements untouched. */
export async function discardPlacementRunFn(
  payload: { eventId: string; runId: string },
  dependencies: { placementRunRepository: PlacementRunRepository },
): Promise<PlacementRun> {
  const run = await loadProposedRun(
    payload.eventId,
    payload.runId,
    dependencies,
  );
  const discarded = await dependencies.placementRunRepository.update(run.id, {
    status: "discarded",
  });
  return discarded ?? run;
}

export function listPlacementRunsFn(
  payload: { eventId: string },
  dependencies: { placementRunRepository: PlacementRunRepository },
): Promise<PlacementRun[]> {
  return dependencies.placementRunRepository.listByEvent(payload.eventId);
}

/**
 * The operator moving a group by hand. Recorded as `manual` + `pinned` so the
 * next incremental run treats it as fixed input rather than undoing it, and the
 * group's now-invalid room assignments are released.
 */
export async function moveGroupPlacementFn(
  payload: {
    eventId: string;
    travelGroupId: string;
    eventHotelId: string;
    pinned: boolean;
  },
  dependencies: SnapshotDeps,
): Promise<GroupPlacement> {
  const eventHotel = await dependencies.eventHotelRepository.get(
    payload.eventHotelId,
  );
  if (!eventHotel || eventHotel.eventId !== payload.eventId) {
    throw new EventHotelNotFoundError();
  }

  const current = await dependencies.groupPlacementRepository.findByTravelGroup(
    payload.travelGroupId,
  );
  if (current && current.eventHotelId !== payload.eventHotelId) {
    await releaseGroupRooms(
      payload.travelGroupId,
      payload.eventId,
      dependencies,
    );
  }

  return dependencies.groupPlacementRepository.place({
    eventId: payload.eventId,
    travelGroupId: payload.travelGroupId,
    eventHotelId: payload.eventHotelId,
    source: "manual",
    pinned: payload.pinned,
    runId: null,
  });
}

/**
 * The operator taking a group out of its hotel — the board's `Без
 * настаняване` column. The placement row is removed and the members' rooms are
 * released; nothing is pinned, so a later placement run may place the group
 * again. A group that is already unplaced is left as it is.
 */
export async function unplaceGroupFn(
  payload: { eventId: string; travelGroupId: string },
  dependencies: SnapshotDeps,
): Promise<void> {
  const group = await dependencies.travelGroupRepository.get(
    payload.travelGroupId,
  );
  if (!group || group.eventId !== payload.eventId) {
    throw new TravelGroupNotFoundError();
  }

  const current = await dependencies.groupPlacementRepository.findByTravelGroup(
    payload.travelGroupId,
  );
  if (!current) return;

  await releaseGroupRooms(payload.travelGroupId, payload.eventId, dependencies);
  await dependencies.groupPlacementRepository.deleteByTravelGroup(
    payload.travelGroupId,
  );
}

/** Bus not found in this event (or referenced across events). */
export class BusNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Автобусът не е намерен в това състезание") {
    super(message);
  }
}

/**
 * Puts a participant on a coach by hand, or takes them off it. Like a manual
 * hotel move this is recorded as `manual`/`pinned`, so the next incremental run
 * honours it instead of reshuffling them.
 */
/**
 * {@link assignBusFn} for a selection, as one change. Run it in one unit of
 * work: a registration outside the event (or a coach of another) fails it all.
 */
export async function assignBusManyFn(
  payload: {
    eventId: string;
    registrationIds: string[];
    busId: string | null;
    pinned: boolean;
  },
  dependencies: Parameters<typeof assignBusFn>[1],
): Promise<void> {
  for (const registrationId of new Set(payload.registrationIds)) {
    await assignBusFn({ ...payload, registrationId }, dependencies);
  }
}

export async function assignBusFn(
  payload: {
    eventId: string;
    registrationId: string;
    busId: string | null;
    pinned: boolean;
  },
  dependencies: {
    registrationRepository: RegistrationRepository;
    busRepository: BusRepository;
    busAssignmentRepository: BusAssignmentRepository;
  },
): Promise<void> {
  const registration = await dependencies.registrationRepository.get(
    payload.registrationId,
  );
  if (!registration || registration.eventId !== payload.eventId) {
    throw new RegistrationNotInEventError();
  }

  if (payload.busId === null) {
    await dependencies.busAssignmentRepository.deleteByRegistrations([
      payload.registrationId,
    ]);
    return;
  }

  const bus = await dependencies.busRepository.get(payload.busId);
  if (!bus || bus.eventId !== payload.eventId) throw new BusNotFoundError();

  await dependencies.busAssignmentRepository.assign({
    eventId: payload.eventId,
    registrationId: payload.registrationId,
    busId: payload.busId,
    source: "manual",
    pinned: payload.pinned,
    runId: null,
  });
}
