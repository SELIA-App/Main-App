import type { ParticipantProfileDto } from "./participant";

export type ParticipationRole =
  | "student"
  | "teacher"
  | "director"
  | "parent"
  | "chaperone";

export type Diet = "omnivore" | "no_pork" | "vegetarian";
export type TshirtSize = "xs" | "s" | "m" | "l" | "xl" | "xxl";
export type TransportationType =
  | "personal"
  | "organized_sofia"
  | "organized_plovdiv";
export type AccommodationType = "personal" | "organized";
export type BenefactorType = "school" | "organization" | "personal" | "none";
export type RegistrationStatus = "confirmed" | "cancelled" | "waitlisted";

export interface RegistrationDto {
  id: string;
  code: string;
  logtoSubject: string;
  eventId: string;
  participationRole: ParticipationRole;
  categoryId: string | null;
  subcategoryId: string | null;
  grade: number | null;
  schoolId: string | null;
  region: string | null;
  settlement: string | null;
  diet: Diet | null;
  tshirtSize: TshirtSize | null;
  transportationType: TransportationType | null;
  transportationDetails: string | null;
  accommodationType: AccommodationType | null;
  benefactorType: BenefactorType | null;
  benefactorDetails: string | null;
  benefactorEik: string | null;
  benefactorCompanyName: string | null;
  guardianSubject: string | null;
  attended: boolean;
  status: RegistrationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RegistrationForm {
  participationRole: ParticipationRole;
  categoryId?: string | null;
  subcategoryId?: string | null;
  grade?: number | null;
  schoolId?: string | null;
  region?: string | null;
  settlement?: string | null;
  diet?: Diet | null;
  tshirtSize?: TshirtSize | null;
  transportationType?: TransportationType | null;
  transportationDetails?: string | null;
  accommodationType?: AccommodationType | null;
  benefactorType?: BenefactorType | null;
  benefactorDetails?: string | null;
  benefactorEik?: string | null;
  benefactorCompanyName?: string | null;
  guardianSubject?: string | null;
}

/** Admin projection: a registration enriched with the participant's profile. */
export interface EventParticipant {
  registration: RegistrationDto;
  participant: ParticipantProfileDto | null;
}

// ---- Select option metadata (labels + status color mapping) ----

export const PARTICIPATION_ROLE_LABELS: Record<ParticipationRole, string> = {
  student: "Ученик",
  teacher: "Учител",
  director: "Директор",
  parent: "Родител",
  chaperone: "Придружител",
};

export const DIET_LABELS: Record<Diet, string> = {
  omnivore: "Всеяден",
  no_pork: "Без свинско",
  vegetarian: "Вегетарианско",
};

export const TSHIRT_SIZES: TshirtSize[] = ["xs", "s", "m", "l", "xl", "xxl"];

export const TRANSPORTATION_LABELS: Record<TransportationType, string> = {
  personal: "Собствен",
  organized_sofia: "Организиран — от София",
  organized_plovdiv: "Организиран — от Пловдив",
};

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
  "cancelled",
  "waitlisted",
];

export const REGISTRATION_STATUS_LABELS: Record<RegistrationStatus, string> = {
  confirmed: "Потвърдена",
  cancelled: "Отказана",
  waitlisted: "Изчакваща",
};

export const REGISTRATION_STATUS_COLORS: Record<RegistrationStatus, string> = {
  confirmed: "var(--brand-green)",
  cancelled: "var(--brand-red)",
  waitlisted: "var(--brand-purple)",
};
