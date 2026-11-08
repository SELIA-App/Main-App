/**
 * Wire shapes for the accommodation & logistics module.
 *
 * Mirrors the backend's `OperationalParticipant` (see
 * backend/src/app/accommodation/viewFns.ts) with one deliberate difference:
 * timestamps are ISO strings here, because that is what JSON delivers. Do not
 * import the backend types — this module owns its wire contract.
 *
 * These shapes were verified against `frontend/src/generated/api-types.d.ts`
 * (the generated Hono RPC client types) — see the gateway implementation for
 * the corrections that came out of that verification (wrapper keys, nesting,
 * fields the wire genuinely doesn't carry).
 */

import type {
  Diet,
  GuardianType,
  RegistrationWithAttendanceDto,
  TshirtGender,
  TshirtSize,
} from "./registration";
import type { ParticipantProfileDto } from "./participant";

/** The single status the admissioner's dropdown works in. */
export type ArrivalStatus = "not_boarded" | "boarded" | "arrived" | "not_coming";

/** How a fee was settled. `null` = not set (legacy "Изберете статус"). */
export type PaymentStatus =
  | "cash"
  | "cash_invoice"
  | "bank_transfer"
  | "proforma"
  | "scholarship"
  | "paid_outbound"
  | "paid_return";

/**
 * Whether staff have reached the participant by phone before the event
 * (legacy "СТАТУС НА ОБАЖДАНЕ", `is_called` 0/1/2). The client always sends
 * the TARGET state — the server never cycles it — so a tri-state toggle
 * computes the next value itself (see `nextCallStatus`).
 */
export type CallStatus = "not_called" | "call_again" | "called";

/** The tri-state toggle's order: not_called → call_again → called → not_called. */
export function nextCallStatus(current: CallStatus): CallStatus {
  if (current === "not_called") return "call_again";
  if (current === "call_again") return "called";
  return "not_called";
}

export type TransportationType =
  | "personal"
  | "organized_sofia"
  | "organized_plovdiv";

export interface OperationalParticipantDto {
  /** The endpoint carries the full registration, including enrollment fields. */
  registration: RegistrationWithAttendanceDto & { participantGroupId: string | null };
  /** Logto profile. Null when the directory lookup fails. */
  participant: ParticipantProfileDto | null;
  guardian: { subject: string; name: string | null; phone: string | null } | null;
  /** „Недовършена регистрация“: an Incomplete registration, or no parent yet. */
  incomplete: boolean;
  school: { id: string; name: string; settlement: string } | null;
  /**
   * `manual`: moved here by hand, so "back to the main group" applies. `note`:
   * the staff-only note on the whole group (shown at the Registry).
   */
  travelGroup: { id: string; name: string; manual: boolean; note: string | null } | null;
  hotel: { eventHotelId: string; hotelId: string; name: string } | null;
  room: { id: string; label: string } | null;
  bus: { id: string; name: string } | null;
  logistics: {
    willAttend: boolean;
    boardedAt: string | null;
    arrivedAt: string | null;
    badgeIssuedAt: string | null;
    status: ArrivalStatus;
    /** Accommodation's call status (the desks'). */
    callStatus: CallStatus;
    /** Logistics' own call status (the escorts'), independent of the desks'. */
    logisticsCallStatus: CallStatus;
    /**
     * Staff-only free-text note (legacy "коментар" — e.g. rooming requests
     * like "настанени заедно"). Never render it on participant-facing pages.
     */
    note: string | null;
  };
  payment: {
    accommodationStatus: PaymentStatus | null;
    /** Transport paid in advance (the accommodation desks record it). */
    transportAdvanceStatus: PaymentStatus | null;
    /** Transport paid on the bus (the coach's escort records it). */
    transportOnBusStatus: PaymentStatus | null;
  };
}

/** The three independently written payment fields of `PATCH …/payment`. */
export type PaymentField =
  | "accommodationStatus"
  | "transportAdvanceStatus"
  | "transportOnBusStatus";

export interface OperationalTotalsDto {
  total: number;
  willAttend: number;
  notComing: number;
  boarded: number;
  arrived: number;
  badgesIssued: number;
  needAccommodation: number;
  organisedTransport: number;
}

export interface OperationalViewDto {
  participants: OperationalParticipantDto[];
  historicalSubstitutions?: OperationalParticipantDto[];
  totals: OperationalTotalsDto;
}

/**
 * The event/hotel association. NOTE: the wire has no hotel display name here —
 * only `hotelId`. The hotel's name lives in the global hotel catalog
 * (`GET /hotels`), which this gateway does not expose (out of this task's
 * scope); a later task needs to add that lookup to resolve a display name.
 */
export interface EventHotelDto {
  id: string;
  hotelId: string;
  capacity: number | null;
  position: number;
}

/** Add a catalog hotel to an event. `capacity: null` = unbounded. */
export interface EventHotelInput {
  hotelId: string;
  capacity: number | null;
  position: number;
}

/** Result of copying another event's hotels onto this one. */
export interface CopyEventHotelsResult {
  hotels: number;
  rooms: number;
}

export interface BusDto {
  id: string;
  name: string;
  operator: string | null;
  capacity: number | null;
  /** Which organised route this coach serves. */
  transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
  departurePoint: string | null;
  departsAt: string | null;
  /** Logto subjects of the coach's escorts (`logistics:boarding`). */
  escortSubjects: string[];
  /** The escorts with their names; only in the coach list (`GET …/buses`). */
  escorts?: { subject: string; name: string | null }[];
}

export interface BusInput {
  name: string;
  operator?: string | null;
  capacity?: number | null;
  transportationType: BusDto["transportationType"];
  departurePoint?: string | null;
  departsAt?: string | null;
}

export interface RoomDto {
  id: string;
  label: string;
  capacity: number | null;
  /**
   * Populated only when the room comes from `listBoard`/`getHotelBoard`;
   * absent from `listRooms`/`createRoom`/`setRoomOccupants`. No participant
   * name is available from any accommodation endpoint — join against
   * `listParticipants` by `registrationId` for a display name.
   */
  occupants?: { registrationId: string }[];
}

export interface TravelGroupDto {
  id: string;
  name: string;
  members: { registrationId: string; participationRole: string }[];
}

/** One hotel's column on the `Хотели и групи` board. */
export interface HotelBoardDto {
  eventHotelId: string;
  hotelId: string;
  /** The catalog hotel's name (its id if the catalog no longer has it). */
  name: string;
  capacity: number | null;
  groups: {
    group: TravelGroupDto;
    /**
     * Raw member summaries — the board endpoint does not run the
     * Logto/school/logistics/payment enrichment `listParticipants` does, so
     * this is NOT `OperationalParticipantDto[]`. Join against
     * `listParticipants` by `registrationId` for names/logistics/payment.
     */
    members: { registrationId: string; participationRole: string }[];
    placement: { source: string; pinned: boolean } | null;
  }[];
  rooms: RoomDto[];
}

export interface PlacementRunDto {
  id: string;
  status: "proposed" | "committed" | "discarded";
  createdAt: string;
  /** Null on legacy/aborted runs — the wire does not guarantee this is set. */
  params: {
    mode: string;
    assignBuses: boolean;
    respectBusCohesion: boolean;
  } | null;
  /** Null until the run has been diffed. */
  diff: {
    summary: {
      groupsPlaced: number;
      groupsMoved: number;
      groupsUnchanged: number;
      groupsPinned: number;
      roomAssignmentsCleared: number;
    };
    hotelOccupancy: {
      eventHotelId: string;
      hotelName: string;
      before: number;
      after: number;
      capacity: number | null;
    }[];
    hotelChanges: {
      travelGroupId: string;
      travelGroupName: string;
      size: number;
      fromEventHotelId: string | null;
      toEventHotelId: string;
      clearedRoomAssignments: number;
    }[];
    hotelRemovals: {
      travelGroupId: string;
      travelGroupName: string;
      clearedRoomAssignments: number;
    }[];
    unplaceableGroups: {
      travelGroupId: string;
      travelGroupName: string;
      size: number;
      reason: string;
    }[];
    busChanges: {
      travelGroupId: string;
      travelGroupName: string;
      fromBusId: string | null;
      toBusId: string;
      registrationIds: string[];
    }[];
    /** IDs only — the wire does not carry a group/travel-group name here. */
    busRemovals: string[];
    diagnostics: {
      studentOnlyGroups: {
        travelGroupId: string;
        travelGroupName: string;
        size: number;
      }[];
      crossBusGroups: {
        travelGroupId: string;
        travelGroupName: string;
        busIds: string[];
      }[];
      unseatedRegistrationIds: string[];
    };
  } | null;
}

/** The global hotel catalog entry — where a hotel's display name lives. */
export interface HotelDto {
  id: string;
  name: string;
  shortName: string | null;
  address: string | null;
}

/** Create/edit body for a catalog hotel (`POST /hotels`, `PATCH /hotels/:hotelId`). */
export interface HotelInput {
  name: string;
  shortName: string | null;
  address: string | null;
}

/**
 * Project the stored presence facts onto the UI's single status.
 *
 * A deliberate mirror of the backend's `deriveArrivalStatus`
 * (backend/src/core/entities/accommodation/logistics.ts), which is the source of
 * truth for this ordering: not_coming > arrived > boarded > not_boarded.
 *
 * It exists here only because the presence mutation endpoints return the raw
 * facts without a derived status, and refetching the whole projection after
 * every desk scan is the cost the cache-patching rule exists to avoid. This is
 * the ONLY place in the frontend allowed to compute a status — everywhere else
 * reads `logistics.status` off the row. If the backend's ordering ever changes,
 * this must change with it.
 */
export function deriveArrivalStatus(facts: {
  willAttend: boolean;
  boardedAt: string | null;
  arrivedAt: string | null;
}): ArrivalStatus {
  if (!facts.willAttend) return "not_coming";
  if (facts.arrivedAt) return "arrived";
  if (facts.boardedAt) return "boarded";
  return "not_boarded";
}

/** Where a Substitution is recorded (ADR 0011). */
export type SubstitutionPlace = "coach" | "registry";

/** The profile fields a completion may fill in; null where the profile has none. */
export interface CompletionProfileDto {
  givenName: string | null;
  middleName: string | null;
  familyName: string | null;
  birthdate: string | null;
  gender: "male" | "female" | null;
}

/** `POST …/substitution/lookup`: the account behind one exact value. */
export type SubstitutionLookupDto =
  | { found: false }
  | {
      found: true;
      subject: string;
      profile: CompletionProfileDto & { email: string | null; phone: string | null };
      /** Already registered for the event, so cannot take the place. */
      alreadyRegistered: boolean;
    };

/** The rest of a registration (ADR 0011); profile fields only where the profile has none. */
export interface RegistrationCompletionInput {
  middleName?: string;
  birthdate?: string;
  gender?: "male" | "female";
  categoryId: string;
  /** Required when the category has labels, empty otherwise. */
  categoryLabelId?: string | null;
  grade: number;
  tshirtSize: TshirtSize;
  tshirtGender: TshirtGender;
  diet?: Diet | null;
  parentName: string;
  parentPhoneNumber: string;
  guardianType: GuardianType;
  guardianName?: string | null;
  guardianPhoneNumber?: string | null;
}

/** `GET …/completion`: what the completion form starts from. */
export interface RegistrationCompletionViewDto {
  profile: CompletionProfileDto;
  registration: {
    categoryId: string | null;
    categoryLabelId: string | null;
    grade: number | null;
    tshirtSize: TshirtSize | null;
    tshirtGender: TshirtGender | null;
    diet: Diet | null;
    parentName: string | null;
    parentPhoneNumber: string | null;
    guardianType: GuardianType | null;
    guardianName: string | null;
    guardianPhoneNumber: string | null;
    accommodationType: "personal" | "organized" | null;
  };
}

export interface SubstituteParticipantInput {
  at: SubstitutionPlace;
  /** The source's coach as the screen saw it; required on the coach. */
  expectedBusId?: string | null;
  /** A found account, or a new one with only what signing in needs. */
  newcomer:
    | { subject: string; givenName?: string; familyName?: string }
    | { email: string; phone: string; givenName: string; familyName: string };
  /** Required at the Registry. */
  completion?: RegistrationCompletionInput;
  confirmBoarded?: boolean;
}

export interface SubstituteParticipantResultDto {
  replacementRegistrationId: string;
  affectedEventHotelIds: string[];
  participantCode: string;
  boardedAt: string | null;
  arrivedAt: string | null;
}
