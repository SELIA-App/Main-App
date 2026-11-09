import type { ParticipantRowDto } from "./participant-list";
import type { ParticipantProfileDto } from "./participant";

export type ParticipationRole =
  "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";

export type Diet = "omnivore" | "no_pork" | "vegetarian";
export type TshirtSize = "xs" | "s" | "m" | "l" | "xl" | "xxl";
export type TshirtGender = "male" | "female";
export type GuardianType = "standalone" | "teacher" | "parent" | "other";
export type TransportationType =
  "personal" | "organized_sofia" | "organized_plovdiv";
export type OrganizedTransportationType = Exclude<
  TransportationType,
  "personal"
>;
/** Answers to the event's transport option groups: group id → chosen choice. */
export type TransportationOptions = Record<string, string>;
export type AccommodationType = "personal" | "organized";
export type BenefactorType = "school" | "organization" | "personal" | "none";
export type RegistrationStatus =
  | "confirmed"
  | "waitlisted"
  | "cancelled_by_participant"
  | "cancelled_by_admin";

export const CANCELLATION_REASON_MIN_LENGTH = 3;
export const CANCELLATION_REASON_MAX_LENGTH = 512;
export const CANCELLATION_REASON_INPUT_MAX_LENGTH = 1000;
const CANCELLATION_REASON_PATTERN = new RegExp(
  "^[А-Яа-яЁёЍѝ0-9№.,;:!?()'\"„“”«»–—/\\s-]+$",
);

export function getCancellationReasonError(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < CANCELLATION_REASON_MIN_LENGTH) {
    return "Причината трябва да съдържа поне 3 символа.";
  }
  if (trimmed.length > CANCELLATION_REASON_MAX_LENGTH) {
    return "Моля, съкратете причината до 512 символа.";
  }
  if (!CANCELLATION_REASON_PATTERN.test(trimmed)) {
    return "Използвайте кирилица и стандартни препинателни знаци.";
  }
  if ((trimmed.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0) < 2) {
    return "Причината трябва да съдържа поне 2 букви на кирилица.";
  }
  return null;
}

export function isValidCancellationReason(value: string): boolean {
  return getCancellationReasonError(value) === null;
}

export type PaymentInfo = {
  payerType?: "self" | "school" | "company" | "grant" | null;
  grantSource?: string | null;
  transactionType?: "bank-transfer" | "cash" | null;

  invoiceDetails?: {
    eik?: string | null;
    name?: string | null;
    address?: string | null;
    vat?: string | null;
    mol?: string | null;
  } | null;
};

export type Payment = Partial<
  Record<"all" | "transport" | "accommodation", PaymentInfo | null>
>;

export interface RegistrationDto {
  id: string;
  code: string;
  logtoSubject: string;
  eventId: string;
  participationRole: ParticipationRole;
  categoryId: string | null;
  subcategoryId: string | null;
  /** The category's label chosen at registration; null when the category has none. */
  categoryLabelId: string | null;
  grade: number | null;
  schoolId: string | null;
  region: string | null;
  settlement: string | null;
  diet: Diet | null;
  tshirtSize: TshirtSize | null;
  tshirtGender: TshirtGender | null;
  guardianType: GuardianType | null;
  parentName: string | null;
  parentPhoneNumber: string | null;
  guardianName: string | null;
  guardianPhoneNumber: string | null;
  guardianSubject: string | null;
  payment: Payment | null;
  transportationType: TransportationType | null;
  transportationOptions: TransportationOptions | null;
  accommodationType: AccommodationType | null;
  certificateWritten: boolean;
  turnedInAt: string | null;
  status: RegistrationStatus;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancelledBySubject: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * A registration plus whether the participant has arrived. Derived from the
 * arrival the Registry recorded: the owner's status track and the events
 * roster show it.
 */
export interface RegistrationWithAttendanceDto extends RegistrationDto {
  attended: boolean;
  /**
   * The additional categories staff added to the person, in the order added
   * (`id` is the category's). The main category is `categoryId`.
   */
  additionalCategories?: AdditionalCategoryRef[];
}

/** One additional category of a person, by the category's id and name. */
export interface AdditionalCategoryRef {
  id: string;
  name: string;
}

export interface RegistrationForm {
  participationRole: ParticipationRole;
  categoryId?: string | null;
  subcategoryId?: string | null;
  /** Required when the chosen category has labels, empty otherwise. */
  categoryLabelId?: string | null;
  grade?: number | null;
  schoolId?: string | null;
  region: string;
  settlement: string;
  diet?: Diet | null;
  tshirtSize: TshirtSize;
  tshirtGender: TshirtGender;
  guardianType?: GuardianType | null;
  parentName?: string | null;
  parentPhoneNumber?: string | null;
  guardianName?: string | null;
  guardianPhoneNumber?: string | null;
  guardianSubject?: string | null;
  transportationType: TransportationType;
  transportationOptions?: TransportationOptions | null;
  accommodationType: AccommodationType;
  payment?: Payment | null;
}

/** Admin projection: a registration enriched with the participant's profile. */
export interface EventParticipant {
  registration: RegistrationWithAttendanceDto;
  /**
   * The list row the projection came from (absent when built from the
   * operational view); its travel and accommodation groups
   * carry the hotel, room, coach and payments (the export preview reads them).
   */
  row?: ParticipantRowDto;
  participant: ParticipantProfileDto | null;
  cancellationActor: ParticipantProfileDto | null;
}

// ---- Select option metadata (labels + status color mapping) ----

export const PARTICIPATION_ROLE_LABELS: Record<ParticipationRole, string> = {
  student: "Ученик",
  teacher: "Учител",
  director: "Директор",
  parent: "Родител",
  chaperone: "Придружител",
  driver: "Шофьор на групата",
};

export const DIET_LABELS: Record<Diet, string> = {
  omnivore: "Всичко",
  no_pork: "Без свинско",
  vegetarian: "Вегетарианско",
};

export const TSHIRT_SIZES: TshirtSize[] = ["xs", "s", "m", "l", "xl", "xxl"];

export const TRANSPORTATION_LABELS: Record<TransportationType, string> = {
  personal: "Собствен",
  organized_sofia: "Организиран — от София",
  organized_plovdiv: "Организиран — от Пловдив",
};

export const ORGANIZED_TRANSPORTATION_TYPES: OrganizedTransportationType[] = [
  "organized_sofia",
  "organized_plovdiv",
];

/** Short route names for admin screens ("София" / "Пловдив"). */
export const TRANSPORT_ROUTE_LABELS: Record<
  OrganizedTransportationType,
  string
> = {
  organized_sofia: "София",
  organized_plovdiv: "Пловдив",
};

/**
 * One admin-configured question for an organised route (e.g. "Кога пристигаш
 * в Пловдив?"), with its selectable answers. Mirrors the backend's
 * `TransportOptionGroup`.
 */
export interface TransportOptionGroupDto {
  id: string;
  eventId: string;
  transportationType: OrganizedTransportationType;
  label: string;
  required: boolean;
  sortOrder: number;
  choices: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TransportOptionGroupInput {
  transportationType: OrganizedTransportationType;
  label: string;
  required: boolean;
  sortOrder: number;
  choices: string[];
}

export const ACCOMMODATION_LABELS: Record<AccommodationType, string> = {
  personal: "Собствено",
  organized: "Организирано (хотел)",
};

export const BENEFACTOR_LABELS: Record<BenefactorType, string> = {
  school: "Училище",
  organization: "Организация",
  personal: "Лично",
  none: "Няма",
};

export const REGISTRATION_STATUSES: RegistrationStatus[] = [
  "confirmed",
  "waitlisted",
  "cancelled_by_participant",
  "cancelled_by_admin",
];

export const ACTIVE_REGISTRATION_STATUSES: RegistrationStatus[] = [
  "confirmed",
  "waitlisted",
];

export function isCancelledRegistrationStatus(
  status: RegistrationStatus,
): boolean {
  return (
    status === "cancelled_by_participant" || status === "cancelled_by_admin"
  );
}

export const GUARDIAN_TYPE_LABELS: Record<GuardianType, string> = {
  standalone: "Самостоятелно",
  teacher: "Учител",
  parent: "Родител",
  other: "Друг",
};

export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatus, string> = {
  confirmed: "Потвърдена",
  cancelled_by_participant: "Отказана от участника",
  cancelled_by_admin: "Отказана от администратор",
  waitlisted: "В изчакване",
};

export const REGISTRATION_STATUS_COLORS: Record<RegistrationStatus, string> = {
  confirmed: "var(--brand-green)",
  waitlisted: "#eab308",
  cancelled_by_participant: "var(--brand-red)",
  cancelled_by_admin: "var(--brand-red)",
};

/**
 * Minimal roster line for users with `scoring:turn-in`: one per participation,
 * so a person in two categories has two lines. Category, division, turn-in and
 * group are that participation's; arrival and „Няма да дойде“ are the person's.
 */
export interface TurnInParticipantDto {
  registrationId: string;
  /** The participation this line is; its key on the desk. */
  participationId: string;
  /** The person's main participation. */
  isMain: boolean;
  code: string;
  fullName: string;
  categoryId: string | null;
  subcategoryId: string | null;
  turnedInAt: string | null;
  /** The Registry recorded the arrival. */
  attended: boolean;
  /** False: marked „Няма да дойде“, so nothing can be turned in or scored. */
  willAttend: boolean;
  /** Their Participant group, turned in with them in a group category. */
  participantGroup: { id: string; name: string } | null;
}
