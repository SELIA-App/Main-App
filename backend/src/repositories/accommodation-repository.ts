import type {
  Bus,
  BusAssignment,
  BusAssignmentRepository,
  BusRepository,
  CreateBusAssignmentInput,
  CreateBusInput,
  CreateTransportOptionGroupInput,
  TransportOptionGroup,
  TransportOptionGroupRepository,
  CreateEventHotelInput,
  CreateGroupPlacementInput,
  CreateHotelInput,
  CreatePlacementRunInput,
  CreateRoomAssignmentInput,
  CreateRoomInput,
  CreateTravelGroupInput,
  CreateTravelGroupOverrideInput,
  DatabaseService,
  EventHotel,
  EventHotelRepository,
  GroupPlacement,
  GroupPlacementRepository,
  Hotel,
  HotelRepository,
  ParticipantLogistics,
  ParticipantLogisticsRepository,
  ParticipantPayment,
  ParticipantPaymentRepository,
  PlacementRun,
  PlacementRunRepository,
  Room,
  RoomAssignment,
  RoomAssignmentRepository,
  RoomRepository,
  TravelGroup,
  TravelGroupOverride,
  TravelGroupOverrideRepository,
  TravelGroupRepository,
  UpsertParticipantLogisticsInput,
  UpsertParticipantPaymentInput,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

/**
 * Drizzle-backed implementations of the accommodation repository ports, built on
 * the generic repository (so no query builder leaks past `infrastructure/`).
 *
 * Every insert-or-update here goes through the atomic `upsertMerge` rather than
 * a find-then-write: these tables are written concurrently by four different
 * operational views, so a check-then-act would lose races.
 *
 * `listBy…s([])` short-circuits to `[]` — an empty `IN ()` is invalid SQL and,
 * worse, some drivers would silently match everything.
 */

export function getHotelRepository(
  databaseService: DatabaseService,
): HotelRepository {
  const base = getGenericRepository<Hotel, CreateHotelInput>(
    DatabaseTable.HOTELS,
    databaseService,
  );
  return {
    ...base,
    listAll() {
      return base.getAll({ orderBy: { field: "name", direction: "asc" } });
    },
    findByName(name: string) {
      return base.findOne([{ field: "name", operator: "eq", value: name }]);
    },
  };
}

export function getEventHotelRepository(
  databaseService: DatabaseService,
): EventHotelRepository {
  const base = getGenericRepository<EventHotel, CreateEventHotelInput>(
    DatabaseTable.EVENT_HOTELS,
    databaseService,
  );
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "position", direction: "asc" },
      });
    },
    findByEventAndHotel(eventId: string, hotelId: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "hotelId", operator: "eq", value: hotelId },
      ]);
    },
  };
}

export function getRoomRepository(
  databaseService: DatabaseService,
): RoomRepository {
  const base = getGenericRepository<Room, CreateRoomInput>(
    DatabaseTable.ROOMS,
    databaseService,
  );
  return {
    ...base,
    listByEventHotel(eventHotelId: string) {
      return base.getAll({
        constraints: [
          { field: "eventHotelId", operator: "eq", value: eventHotelId },
        ],
        orderBy: { field: "label", direction: "asc" },
      });
    },
    listByEventHotels(eventHotelIds: string[]) {
      if (eventHotelIds.length === 0) return Promise.resolve([]);
      return base.getAll({
        constraints: [
          { field: "eventHotelId", operator: "in", value: eventHotelIds },
        ],
        orderBy: { field: "label", direction: "asc" },
      });
    },
  };
}

export function getRoomAssignmentRepository(
  databaseService: DatabaseService,
): RoomAssignmentRepository {
  const base = getGenericRepository<RoomAssignment, CreateRoomAssignmentInput>(
    DatabaseTable.ROOM_ASSIGNMENTS,
    databaseService,
  );
  return {
    ...base,
    listByRooms(roomIds: string[]) {
      if (roomIds.length === 0) return Promise.resolve([]);
      return base.getAll({
        constraints: [{ field: "roomId", operator: "in", value: roomIds }],
      });
    },
    listByRegistrations(registrationIds: string[]) {
      if (registrationIds.length === 0) return Promise.resolve([]);
      return base.getAll({
        constraints: [
          { field: "registrationId", operator: "in", value: registrationIds },
        ],
      });
    },
    findByRegistration(registrationId: string) {
      return base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
      ]);
    },
    async deleteByRegistrations(registrationIds: string[]) {
      if (registrationIds.length === 0) return;
      const rows = await base.getAll({
        constraints: [
          { field: "registrationId", operator: "in", value: registrationIds },
        ],
      });
      await Promise.all(rows.map((row) => base.delete(row.id)));
    },
    // One room per registration: the unique key is the registration, so moving
    // someone is an update in place, not a delete-then-insert.
    assign(input: CreateRoomAssignmentInput) {
      return databaseService.upsertMerge<RoomAssignment>(
        DatabaseTable.ROOM_ASSIGNMENTS,
        { ...input },
        ["registrationId"],
      );
    },
  };
}

export function getTravelGroupRepository(
  databaseService: DatabaseService,
): TravelGroupRepository {
  const base = getGenericRepository<TravelGroup, CreateTravelGroupInput>(
    DatabaseTable.TRAVEL_GROUPS,
    databaseService,
  );
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "name", direction: "asc" },
      });
    },
    findByEventAndSchool(eventId: string, schoolId: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "schoolId", operator: "eq", value: schoolId },
      ]);
    },
    findByOwnerRegistration(registrationId: string) {
      return base.findOne([
        {
          field: "ownerRegistrationId",
          operator: "eq",
          value: registrationId,
        },
      ]);
    },
    // Atomic on the unique key: concurrent syncs converge on one row rather
    // than racing to insert two groups for the same school.
    ensureForSchool(input: CreateTravelGroupInput) {
      return databaseService.upsertMerge<TravelGroup>(
        DatabaseTable.TRAVEL_GROUPS,
        { ...input },
        ["eventId", "schoolId"],
      );
    },
    ensureForOwner(input: CreateTravelGroupInput) {
      return databaseService.upsertMerge<TravelGroup>(
        DatabaseTable.TRAVEL_GROUPS,
        { ...input },
        ["ownerRegistrationId"],
      );
    },
  };
}

export function getTravelGroupOverrideRepository(
  databaseService: DatabaseService,
): TravelGroupOverrideRepository {
  const base = getGenericRepository<
    TravelGroupOverride,
    CreateTravelGroupOverrideInput
  >(DatabaseTable.TRAVEL_GROUP_OVERRIDES, databaseService);
  return {
    ...base,
    listByGroups(travelGroupIds: string[]) {
      if (travelGroupIds.length === 0) return Promise.resolve([]);
      return base.getAll({
        constraints: [
          { field: "travelGroupId", operator: "in", value: travelGroupIds },
        ],
      });
    },
    listByRegistrations(registrationIds: string[]) {
      if (registrationIds.length === 0) return Promise.resolve([]);
      return base.getAll({
        constraints: [
          { field: "registrationId", operator: "in", value: registrationIds },
        ],
      });
    },
    findByRegistration(registrationId: string) {
      return base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
      ]);
    },
    set(input: CreateTravelGroupOverrideInput) {
      return databaseService.upsertMerge<TravelGroupOverride>(
        DatabaseTable.TRAVEL_GROUP_OVERRIDES,
        { ...input },
        ["registrationId"],
      );
    },
    async clearForRegistration(registrationId: string) {
      const existing = await base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
      ]);
      if (existing) await base.delete(existing.id);
    },
  };
}

export function getGroupPlacementRepository(
  databaseService: DatabaseService,
): GroupPlacementRepository {
  const base = getGenericRepository<GroupPlacement, CreateGroupPlacementInput>(
    DatabaseTable.GROUP_PLACEMENTS,
    databaseService,
  );
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    listByEventHotel(eventHotelId: string) {
      return base.getAll({
        constraints: [
          { field: "eventHotelId", operator: "eq", value: eventHotelId },
        ],
      });
    },
    findByTravelGroup(travelGroupId: string) {
      return base.findOne([
        { field: "travelGroupId", operator: "eq", value: travelGroupId },
      ]);
    },
    place(input: CreateGroupPlacementInput) {
      return databaseService.upsertMerge<GroupPlacement>(
        DatabaseTable.GROUP_PLACEMENTS,
        { ...input },
        ["travelGroupId"],
      );
    },
    async deleteByTravelGroup(travelGroupId: string) {
      const existing = await base.findOne([
        { field: "travelGroupId", operator: "eq", value: travelGroupId },
      ]);
      if (existing) await base.delete(existing.id);
    },
  };
}

export function getPlacementRunRepository(
  databaseService: DatabaseService,
): PlacementRunRepository {
  const base = getGenericRepository<PlacementRun, CreatePlacementRunInput>(
    DatabaseTable.PLACEMENT_RUNS,
    databaseService,
  );
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "createdAt", direction: "desc" },
      });
    },
    findLatestProposed(eventId: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "status", operator: "eq", value: "proposed" },
      ]);
    },
  };
}

export function getBusRepository(
  databaseService: DatabaseService,
): BusRepository {
  const base = getGenericRepository<Bus, CreateBusInput>(
    DatabaseTable.BUSES,
    databaseService,
  );
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "name", direction: "asc" },
      });
    },
    findByEventAndName(eventId: string, name: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "name", operator: "eq", value: name },
      ]);
    },
  };
}

export function getTransportOptionGroupRepository(
  databaseService: DatabaseService,
): TransportOptionGroupRepository {
  const base = getGenericRepository<
    TransportOptionGroup,
    CreateTransportOptionGroupInput
  >(DatabaseTable.TRANSPORT_OPTION_GROUPS, databaseService);
  return {
    ...base,
    async listByEvent(eventId: string) {
      const groups = await base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "sortOrder", direction: "asc" },
      });
      // Route first, then the admin's order, then creation for a stable tie-break.
      return groups.sort(
        (a, b) =>
          a.transportationType.localeCompare(b.transportationType) ||
          a.sortOrder - b.sortOrder ||
          a.createdAt.getTime() - b.createdAt.getTime(),
      );
    },
  };
}

export function getBusAssignmentRepository(
  databaseService: DatabaseService,
): BusAssignmentRepository {
  const base = getGenericRepository<BusAssignment, CreateBusAssignmentInput>(
    DatabaseTable.BUS_ASSIGNMENTS,
    databaseService,
  );
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    listByBus(busId: string) {
      return base.getAll({
        constraints: [{ field: "busId", operator: "eq", value: busId }],
      });
    },
    findByRegistration(registrationId: string) {
      return base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
      ]);
    },
    assign(input: CreateBusAssignmentInput) {
      return databaseService.upsertMerge<BusAssignment>(
        DatabaseTable.BUS_ASSIGNMENTS,
        { ...input },
        ["registrationId"],
      );
    },
    async deleteByRegistrations(registrationIds: string[]) {
      if (registrationIds.length === 0) return;
      const rows = await base.getAll({
        constraints: [
          { field: "registrationId", operator: "in", value: registrationIds },
        ],
      });
      await Promise.all(rows.map((row) => base.delete(row.id)));
    },
  };
}

export function getParticipantLogisticsRepository(
  databaseService: DatabaseService,
): ParticipantLogisticsRepository {
  const base = getGenericRepository<
    ParticipantLogistics,
    UpsertParticipantLogisticsInput
  >(DatabaseTable.PARTICIPANT_LOGISTICS, databaseService);
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    findByRegistration(registrationId: string) {
      return base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
      ]);
    },
    // Partial by design: `upsertMerge` only writes the keys present in `input`,
    // so the bus view setting `boardedAt` can't wipe the admissioner's
    // `arrivedAt` (or vice versa) on the same row.
    upsertState(input: UpsertParticipantLogisticsInput) {
      return databaseService.upsertMerge<ParticipantLogistics>(
        DatabaseTable.PARTICIPANT_LOGISTICS,
        { ...input },
        ["registrationId"],
      );
    },
  };
}

export function getParticipantPaymentRepository(
  databaseService: DatabaseService,
): ParticipantPaymentRepository {
  const base = getGenericRepository<
    ParticipantPayment,
    UpsertParticipantPaymentInput
  >(DatabaseTable.PARTICIPANT_PAYMENTS, databaseService);
  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    findByRegistration(registrationId: string) {
      return base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
      ]);
    },
    upsertState(input: UpsertParticipantPaymentInput) {
      return databaseService.upsertMerge<ParticipantPayment>(
        DatabaseTable.PARTICIPANT_PAYMENTS,
        { ...input },
        ["registrationId"],
      );
    },
  };
}
