import type { ArrivalStatus, CallStatus, PaymentStatus } from "./accommodation";
import type { CertificateStatus } from "./participation";
import type {
  AccommodationType,
  Diet,
  GuardianType,
  ParticipationRole,
  Payment,
  RegistrationStatus,
  TransportationOptions,
  TransportationType,
  TshirtGender,
  TshirtSize,
} from "./registration";

/**
 * The one participant list (`GET /events/:eventId/participants`, ADR 0002).
 * Mirrors `participantRowSchema` in backend/src/core/entities/participant-list.ts:
 * every row has Basics; the other groups are present only when the caller's
 * permissions unlock them (plan §4a).
 */
export type FieldGroup =
  | "basics"
  | "travel"
  | "accommodation"
  | "personal"
  | "certificates"
  | "turnIn"
  | "awards"
  | "admin";

/** One participation as the turn-in desk sees it (`turnInParticipationSchema`). */
export interface TurnInParticipationDto {
  id: string;
  isMain: boolean;
  categoryId: string | null;
  subcategoryId: string | null;
  participantGroup: { id: string; name: string } | null;
  /** The participation's label in this category; helps form groups, not a ranking field. */
  categoryLabelName: string | null;
  turnedInAt: string | null;
}

/**
 * One certificate line: a participation with its own written mark and its own
 * category's rank (`certificateParticipationSchema`). A non-student's empty
 * main participation is their certificate for taking part.
 */
export interface CertificateParticipationDto {
  id: string;
  isMain: boolean;
  categoryId: string | null;
  categoryName?: string | null;
  subcategoryId: string | null;
  certificateStatus: CertificateStatus;
  rank: number | null;
  laureate: boolean;
}

export interface ParticipantRowDto {
  /** The registration id. */
  id: string;
  basics: {
    code: string;
    name: string | null;
    givenName: string | null;
    middleName: string | null;
    familyName: string | null;
    /** The three names, the father's name as an initial („Иван П. Петров“). */
    shortName: string | null;
    participationRole: ParticipationRole;
    school: { id: string; name: string; settlement: string } | null;
    settlement: string | null;
    grade: number | null;
    categoryId: string | null;
    subcategoryId: string | null;
    /** The additional categories, in the order they were added. */
    additionalCategories: { participationId: string; categoryId: string; name: string }[];
    status: RegistrationStatus;
  };
  travel?: {
    phone: string | null;
    guardian: { subject: string; name: string | null } | null;
    transportationType: TransportationType | null;
    transportationOptions: TransportationOptions | null;
    hotel: { eventHotelId: string; hotelId: string; name: string } | null;
    bus: { id: string; name: string } | null;
    /** The travel group's name only; the same group as `accommodation.travelGroup`. */
    travelGroup: { id: string; name: string } | null;
    boardedAt: string | null;
    /** „Няма да дойде“ when false; the same fact as `accommodation.willAttend`. */
    willAttend: boolean;
    /** Logistics' own call status (the escorts'). */
    logisticsCallStatus: CallStatus;
    /** Transport, paid in advance at the desks or on the bus. */
    transportStatus: PaymentStatus | null;
    cancellationReason?: string | null;
    /** „Недовършена регистрация“: an Incomplete registration, or no parent yet. */
    incomplete: boolean;
  };
  accommodation?: {
    accommodationType: AccommodationType | null;
    travelGroup: { id: string; name: string; manual: boolean; note: string | null } | null;
    room: { id: string; label: string } | null;
    accommodationStatus: PaymentStatus | null;
    willAttend: boolean;
    callStatus: CallStatus;
    note: string | null;
    arrivedAt: string | null;
    badgeIssuedAt: string | null;
    arrivalStatus: ArrivalStatus;
    cancellationReason?: string | null;
  };
  personal?: {
    email: string | null;
    username: string | null;
    birthdate: string | null;
    gender: string | null;
    diet: Diet | null;
    tshirtSize: TshirtSize | null;
    tshirtGender: TshirtGender | null;
    guardianType: GuardianType | null;
    guardianName: string | null;
    guardianPhoneNumber: string | null;
    guardianPhone: string | null;
    payment: Payment | null;
    region: string | null;
    parentName: string | null;
    parentPhoneNumber: string | null;
    teacherSubject: string | null;
  };
  certificates?: {
    /** The main participation's certificate, rank and laureate status. */
    certificateStatus: CertificateStatus;
    rank: number | null;
    laureate: boolean;
    /** Every participation, the main one first, each with its own mark, rank and laureate status. */
    participations: CertificateParticipationDto[];
    /** Came to the competition (the Registry recorded the arrival). */
    attended: boolean;
    /** The account is on the event's team or its jury. */
    teamOrJury: boolean;
  };
  turnIn?: {
    /** The main participation's turn-in and group. */
    turnedInAt: string | null;
    attended: boolean;
    willAttend: boolean;
    participantGroup: { id: string; name: string } | null;
    /** Every participation, the main one first, each turned in and grouped on its own. */
    participations: TurnInParticipationDto[];
  };
  /** For the awards: who accompanies the participant, two names only. */
  awards?: {
    /** None when the participant travels alone („Самостоятелно“) or no name is known. */
    guardian: { type: Exclude<GuardianType, "standalone">; name: string } | null;
  };
  admin?: {
    logtoSubject: string;
    attended: boolean;
    participantGroupId: string | null;
    /** The main participation's label, for editing it. */
    categoryLabelId: string | null;
    cancellationReason: string | null;
    cancelledAt: string | null;
    cancelledBySubject: string | null;
    cancelledByName: string | null;
    createdAt: string;
    updatedAt: string;
  };
}

export interface ParticipantListDto {
  groups: FieldGroup[];
  participants: ParticipantRowDto[];
  historicalSubstitutions?: ParticipantRowDto[];
}

/**
 * The expanded participant table laid out for its Excel export
 * (`POST /events/:eventId/export/participant-table`). Mirrors
 * `participantTableReportSchema` in
 * backend/src/core/entities/participant-table-report.ts. `sums` holds, per
 * column, how many rows answer „Да“, or null for a column that is not summed.
 */
export type ParticipantTableReportLine =
  | { kind: "group"; depth: number; label: string; count: number; sums: (number | null)[] }
  | { kind: "row"; depth: number; cells: (string | number)[] };

export interface ParticipantTableReport {
  columns: { label: string; summable: boolean }[];
  lines: ParticipantTableReportLine[];
  total: { count: number; sums: (number | null)[] };
}
