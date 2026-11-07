import type {
  BoardingChangeDto,
  RegistryChangeDto,
  LiveChangesDto,
  ParticipationRole,
  RegistrationDto,
} from "@/core/entities";
import type { RegistrationUpdate } from "./registration-gateway";
import type {
  BusDto,
  BusInput,
  CopyEventHotelsResult,
  EventHotelDto,
  EventHotelInput,
  HotelBoardDto,
  HotelDto,
  HotelInput,
  OperationalViewDto,
  PaymentStatus,
  PlacementRunDto,
  RoomDto,
  TravelGroupDto,
  ArrivalStatus,
  CallStatus,
  PaymentField,
  RegistrationCompletionInput,
  RegistrationCompletionViewDto,
  SubstituteParticipantInput,
  SubstituteParticipantResultDto,
  SubstitutionLookupDto,
} from "@/core/entities/accommodation";

/** What the desk form shows of a sign-in account found by exact e-mail or phone. */
export type AccountLookupDto =
  | { found: false }
  | {
      found: true;
      subject: string;
      profile: {
        givenName: string | null;
        middleName: string | null;
        familyName: string | null;
        birthdate: string | null;
        gender: string | null;
        email: string | null;
        phone: string | null;
      };
    };

/** Body of `POST /events/:eventId/participants` (staff register a participant). */
export interface DeskParticipantInput {
  identifier: { email?: string; phone?: string };
  profile: {
    givenName: string;
    middleName: string;
    familyName: string;
    birthdate: string;
    gender: "male" | "female";
  };
  form: RegistrationUpdate & { participationRole: ParticipationRole };
  note?: string;
  /** Needs `accommodation:arrivals` or `accommodation:admin`. */
  markArrived?: boolean;
  payment?: Partial<
    Record<"accommodationStatus" | "transportAdvanceStatus", PaymentStatus | null>
  >;
}

export interface AccommodationGateway {
  /** Регистратура, both bus screens, Участници and Всички данни: the one participant list (`GET /events/:eventId/participants`) in the former projection shape. */
  listParticipants(eventId: string): Promise<OperationalViewDto>;

  /** The global hotel catalog — the only place a hotel's display name lives. */
  listHotels(): Promise<HotelDto[]>;
  /** 409 when another hotel already has that name. */
  createHotel(input: HotelInput): Promise<HotelDto>;
  /** 404 if the hotel is gone; 409 when another hotel already has that name. */
  updateHotel(hotelId: string, input: Partial<HotelInput>): Promise<HotelDto>;

  listEventHotels(eventId: string): Promise<EventHotelDto[]>;
  addEventHotel(eventId: string, input: EventHotelInput): Promise<EventHotelDto>;
  updateEventHotel(
    eventId: string,
    eventHotelId: string,
    input: { capacity?: number | null; position?: number },
  ): Promise<EventHotelDto>;
  /** 409 while groups are placed or participants roomed in the hotel. */
  removeEventHotel(eventId: string, eventHotelId: string): Promise<void>;
  /** Only for an event with no hotels yet — 409 otherwise. */
  copyEventHotels(
    eventId: string,
    sourceEventId: string,
  ): Promise<CopyEventHotelsResult>;
  listBuses(eventId: string): Promise<BusDto[]>;
  createBus(eventId: string, input: BusInput): Promise<BusDto>;
  updateBus(eventId: string, busId: string, input: Partial<BusInput>): Promise<BusDto>;
  /** 409 while passengers are still assigned to the coach. */
  deleteBus(eventId: string, busId: string): Promise<void>;
  /**
   * Replace a coach's escorts (new ones from the event's team); 409 when one
   * already escorts another coach.
   */
  setBusEscorts(
    eventId: string,
    busId: string,
    subjects: string[],
    /** Gives the role „Придружител автобус“ to the escorts who lack it (409 without). */
    grantRole: boolean,
  ): Promise<BusDto>;
  /** Put a participant on a coach by hand (pinned), or take them off (`null`). */
  /** `PATCH /events/:eventId/bus-assignments`: a selection at once, as one change. */
  assignBusMany(
    eventId: string,
    registrationIds: string[],
    busId: string | null,
  ): Promise<void>;
  listTravelGroups(eventId: string): Promise<TravelGroupDto[]>;

  /** All hotels' board in one call (admin scope). */
  listBoard(eventId: string): Promise<HotelBoardDto[]>;
  /** One hotel's board (hotel scope). */
  getHotelBoard(eventId: string, eventHotelId: string): Promise<HotelBoardDto>;

  listRooms(eventId: string, eventHotelId: string): Promise<RoomDto[]>;
  createRoom(eventId: string, eventHotelId: string, label: string): Promise<RoomDto>;
  deleteRoom(roomId: string): Promise<void>;
  /**
   * REPLACES the room's occupant list. Send the resulting membership, not a
   * diff. NOTE: the endpoint returns only the resulting occupant count, not
   * the room — refetch `listRooms`/`listBoard` for the updated occupant list.
   */
  setRoomOccupants(
    roomId: string,
    registrationIds: string[],
  ): Promise<{ occupants: number }>;

  setArrivalStatus(
    eventId: string,
    registrationId: string,
    status: ArrivalStatus,
  ): Promise<OperationalParticipantLogistics>;
  setBoarding(
    eventId: string,
    registrationId: string,
    boarded: boolean,
  ): Promise<OperationalParticipantLogistics>;
  /** `POST /events/:eventId/boarding/not-boarded`: a selection not aboard, as one change. */
  markNotBoardedMany(
    eventId: string,
    registrationIds: string[],
  ): Promise<OperationalParticipantLogistics[]>;
  /** `GET /events/:eventId/boarding/changes?since=`: only the changed rows. */
  boardingChanges(
    eventId: string,
    since?: string,
  ): Promise<LiveChangesDto<BoardingChangeDto>>;
  /** `GET /events/:eventId/registry/changes?since=`: only the changed rows. */
  registryChanges(
    eventId: string,
    since?: string,
  ): Promise<LiveChangesDto<RegistryChangeDto>>;
  setAttendanceIntent(
    eventId: string,
    registrationId: string,
    willAttend: boolean,
  ): Promise<OperationalParticipantLogistics>;
  /** Sends the TARGET state — the server never cycles it. */
  setCallStatus(
    eventId: string,
    registrationId: string,
    callStatus: CallStatus,
  ): Promise<OperationalParticipantLogistics>;
  /** Logistics' own call status (the coach's „Обаждане“); the TARGET state. */
  setLogisticsCallStatus(
    eventId: string,
    registrationId: string,
    callStatus: CallStatus,
  ): Promise<OperationalParticipantLogistics>;
  /**
   * „Няма да дойде“ on the coach: `{ notComing: true }` marks it, `{ notComing:
   * false, board }` undoes it (with `board`, also marks them aboard).
   */
  setCoachNotComing(
    eventId: string,
    registrationId: string,
    input: { notComing: true } | { notComing: false; board: boolean },
  ): Promise<OperationalParticipantLogistics>;
  /** Staff-only note; `null` (or blank, server-side) clears it. Max 2000 chars. */
  setStaffNote(
    eventId: string,
    registrationId: string,
    note: string | null,
  ): Promise<OperationalParticipantLogistics>;
  /** Staff-only note on a travel group; `null` (or blank, server-side) clears it. */
  setTravelGroupNote(
    eventId: string,
    travelGroupId: string,
    note: string | null,
  ): Promise<void>;
  /** Send ONLY the field the calling screen owns. Omitted = untouched; null = cleared. */
  setPayment(
    eventId: string,
    registrationId: string,
    input: Partial<Record<PaymentField, PaymentStatus | null>>,
  ): Promise<Record<PaymentField, PaymentStatus | null>>;

  /** Read-only: the account an exact e-mail or phone belongs to, if any. */
  lookupAccount(
    eventId: string,
    identifier: { email?: string; phone?: string },
  ): Promise<AccountLookupDto>;
  /** Staff register a participant: finds or creates the account, confirmed registration. */
  createParticipant(
    eventId: string,
    input: DeskParticipantInput,
  ): Promise<{ registration: RegistrationDto; accountCreated: boolean }>;

  /** `POST …/substitution/lookup`: one exact e-mail, phone, code or Logto ID. */
  findNewcomer(eventId: string, query: string): Promise<SubstitutionLookupDto>;
  /** `POST …/participants/:registrationId/substitute` (ADR 0011). */
  substituteParticipant(
    eventId: string,
    sourceRegistrationId: string,
    input: SubstituteParticipantInput,
  ): Promise<SubstituteParticipantResultDto>;
  /** `GET …/participants/:registrationId/completion`. */
  getCompletion(
    eventId: string,
    registrationId: string,
  ): Promise<RegistrationCompletionViewDto>;
  /** `PUT …/participants/:registrationId/completion`. */
  completeRegistration(
    eventId: string,
    registrationId: string,
    input: RegistrationCompletionInput,
  ): Promise<RegistrationDto>;

  /** Move a group to a hotel; `unplaceGroup` takes it out of one. */
  movePlacement(
    eventId: string,
    travelGroupId: string,
    input: { eventHotelId: string; pinned: boolean },
  ): Promise<void>;
  /** Take a group out of its hotel (Без настаняване); frees its rooms. */
  unplaceGroup(eventId: string, travelGroupId: string): Promise<void>;
  /**
   * Split members off into a new subgroup. `eventHotelId` omitted = the source
   * group's hotel; `null` = no hotel.
   */
  splitTravelGroup(
    eventId: string,
    travelGroupId: string,
    input: { registrationIds: string[]; eventHotelId?: string | null },
  ): Promise<{ id: string; name: string }>;
  /** Move one participant into a group; `null` = back to their main group. */
  assignTravelGroup(
    eventId: string,
    registrationId: string,
    travelGroupId: string | null,
  ): Promise<void>;

  createPlacementRun(
    eventId: string,
    params: { mode: "incremental" | "reset"; assignBuses: boolean; respectBusCohesion: boolean },
  ): Promise<PlacementRunDto>;
  commitPlacementRun(eventId: string, runId: string): Promise<void>;
  discardPlacementRun(eventId: string, runId: string): Promise<void>;
  listPlacementRuns(eventId: string): Promise<PlacementRunDto[]>;
}

/**
 * The `logistics` block every presence mutation returns. This is the raw
 * `ParticipantLogistics` row — the wire does NOT include a derived
 * `ArrivalStatus` here (that's only computed by `listParticipants`'s
 * enrichment). Callers that need the derived status after a mutation must
 * refetch `listParticipants`.
 */
export interface OperationalParticipantLogistics {
  willAttend: boolean;
  boardedAt: string | null;
  arrivedAt: string | null;
  badgeIssuedAt: string | null;
  callStatus: CallStatus;
  logisticsCallStatus: CallStatus;
  note: string | null;
}
