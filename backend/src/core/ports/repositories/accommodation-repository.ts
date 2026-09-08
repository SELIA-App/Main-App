import type {
  Bus,
  BusAssignment,
  CreateBusAssignmentInput,
  CreateBusInput,
  CreateEventHotelInput,
  CreateGroupPlacementInput,
  CreateHotelInput,
  CreatePlacementRunInput,
  CreateRoomAssignmentInput,
  CreateRoomInput,
  CreateTravelGroupInput,
  CreateTravelGroupOverrideInput,
  CreateTransportOptionGroupInput,
  EventHotel,
  GroupPlacement,
  Hotel,
  ParticipantLogistics,
  ParticipantPayment,
  PlacementRun,
  Room,
  RoomAssignment,
  TravelGroup,
  TravelGroupOverride,
  TransportOptionGroup,
  UpsertParticipantLogisticsInput,
  UpsertParticipantPaymentInput,
} from "../../entities/accommodation/index";
import type { GenericRepository } from "./generic-repository";

/**
 * Repository ports for the accommodation & logistics module. Grouped in one file
 * because they are one bounded context read and written together; each is still
 * its own interface so the seam stays per-aggregate.
 */

export interface HotelRepository
  extends GenericRepository<Hotel, CreateHotelInput> {
  listAll(): Promise<Hotel[]>;
  findByName(name: string): Promise<Hotel | null>;
}

export interface EventHotelRepository
  extends GenericRepository<EventHotel, CreateEventHotelInput> {
  listByEvent(eventId: string): Promise<EventHotel[]>;
  findByEventAndHotel(
    eventId: string,
    hotelId: string,
  ): Promise<EventHotel | null>;
}

export interface RoomRepository extends GenericRepository<Room, CreateRoomInput> {
  listByEventHotel(eventHotelId: string): Promise<Room[]>;
  listByEventHotels(eventHotelIds: string[]): Promise<Room[]>;
}

export interface RoomAssignmentRepository
  extends GenericRepository<RoomAssignment, CreateRoomAssignmentInput> {
  listByRooms(roomIds: string[]): Promise<RoomAssignment[]>;
  listByRegistrations(registrationIds: string[]): Promise<RoomAssignment[]>;
  findByRegistration(registrationId: string): Promise<RoomAssignment | null>;
  deleteByRegistrations(registrationIds: string[]): Promise<void>;
  /** Moves a participant into a room, replacing any room they already had. */
  assign(input: CreateRoomAssignmentInput): Promise<RoomAssignment>;
}

export interface TravelGroupRepository
  extends GenericRepository<TravelGroup, CreateTravelGroupInput> {
  listByEvent(eventId: string): Promise<TravelGroup[]>;
  findByEventAndSchool(
    eventId: string,
    schoolId: string,
  ): Promise<TravelGroup | null>;
  findByOwnerRegistration(
    registrationId: string,
  ): Promise<TravelGroup | null>;
  /**
   * Insert-or-return for a school's group, atomic on `(eventId, schoolId)` — so
   * two concurrent syncs can't mint two groups for one school.
   */
  ensureForSchool(input: CreateTravelGroupInput): Promise<TravelGroup>;
  /** Same, keyed on the owning registration (singleton, no-school groups). */
  ensureForOwner(input: CreateTravelGroupInput): Promise<TravelGroup>;
}

export interface TravelGroupOverrideRepository
  extends GenericRepository<TravelGroupOverride, CreateTravelGroupOverrideInput> {
  listByGroups(travelGroupIds: string[]): Promise<TravelGroupOverride[]>;
  listByRegistrations(
    registrationIds: string[],
  ): Promise<TravelGroupOverride[]>;
  findByRegistration(
    registrationId: string,
  ): Promise<TravelGroupOverride | null>;
  /** Sets (or replaces) where a registration is forced to sit. */
  set(input: CreateTravelGroupOverrideInput): Promise<TravelGroupOverride>;
  clearForRegistration(registrationId: string): Promise<void>;
}

export interface GroupPlacementRepository
  extends GenericRepository<GroupPlacement, CreateGroupPlacementInput> {
  listByEvent(eventId: string): Promise<GroupPlacement[]>;
  listByEventHotel(eventHotelId: string): Promise<GroupPlacement[]>;
  findByTravelGroup(travelGroupId: string): Promise<GroupPlacement | null>;
  /** Atomic insert-or-update on the `travelGroupId` unique key. */
  place(input: CreateGroupPlacementInput): Promise<GroupPlacement>;
  deleteByTravelGroup(travelGroupId: string): Promise<void>;
}

export interface PlacementRunRepository
  extends GenericRepository<PlacementRun, CreatePlacementRunInput> {
  listByEvent(eventId: string): Promise<PlacementRun[]>;
  findLatestProposed(eventId: string): Promise<PlacementRun | null>;
}

export interface BusRepository extends GenericRepository<Bus, CreateBusInput> {
  listByEvent(eventId: string): Promise<Bus[]>;
  findByEventAndName(eventId: string, name: string): Promise<Bus | null>;
}

export interface TransportOptionGroupRepository
  extends GenericRepository<
    TransportOptionGroup,
    CreateTransportOptionGroupInput
  > {
  /** All groups of an event, ordered by route then `sortOrder`. */
  listByEvent(eventId: string): Promise<TransportOptionGroup[]>;
}

export interface BusAssignmentRepository
  extends GenericRepository<BusAssignment, CreateBusAssignmentInput> {
  listByEvent(eventId: string): Promise<BusAssignment[]>;
  listByBus(busId: string): Promise<BusAssignment[]>;
  findByRegistration(registrationId: string): Promise<BusAssignment | null>;
  /** Atomic insert-or-update on the `registrationId` unique key. */
  assign(input: CreateBusAssignmentInput): Promise<BusAssignment>;
  deleteByRegistrations(registrationIds: string[]): Promise<void>;
}

export interface ParticipantLogisticsRepository
  extends GenericRepository<
    ParticipantLogistics,
    UpsertParticipantLogisticsInput
  > {
  listByEvent(eventId: string): Promise<ParticipantLogistics[]>;
  findByRegistration(
    registrationId: string,
  ): Promise<ParticipantLogistics | null>;
  /**
   * Atomic insert-or-update on `registrationId`. Only the supplied fields are
   * written, so the bus view can set boarding without clobbering the
   * admissioner's arrival stamp.
   */
  upsertState(
    input: UpsertParticipantLogisticsInput,
  ): Promise<ParticipantLogistics>;
}

export interface ParticipantPaymentRepository
  extends GenericRepository<ParticipantPayment, UpsertParticipantPaymentInput> {
  listByEvent(eventId: string): Promise<ParticipantPayment[]>;
  findByRegistration(
    registrationId: string,
  ): Promise<ParticipantPayment | null>;
  /** Atomic insert-or-update on `registrationId`, supplied fields only. */
  upsertState(
    input: UpsertParticipantPaymentInput,
  ): Promise<ParticipantPayment>;
}
