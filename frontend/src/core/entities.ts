// Domain types mirroring the registration API's DTOs. Dates arrive as ISO
// strings over JSON.

export type EventStatus = "draft" | "open" | "closed";

export interface EventTypeDto {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventDto {
  id: string;
  name: string;
  slug: string;
  eventTypeId: string | null;
  status: EventStatus;
  startsAt: string | null;
  endsAt: string | null;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryDto {
  id: string;
  eventTypeId: string;
  name: string;
  slug: string;
  scoreTemplate: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubcategoryDto {
  id: string;
  categoryId: string;
  name: string;
  minGrade: number | null;
  maxGrade: number | null;
  createdAt: string;
  updatedAt: string;
}

export type SchoolOwnership =
  | "municipal"
  | "state"
  | "private"
  | "spiritual"
  | "international_contract";

export type SchoolOperationStatus =
  | "active"
  | "temporarily_inactive"
  | "inactive";

export interface SchoolDto {
  id: string;
  fullName: string;
  shortName: string | null;
  region: string;
  settlement: string;
  ownership: SchoolOwnership;
  operationStatus: SchoolOperationStatus;
  typeId: string;
  createdAt: string;
  updatedAt: string;
}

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
export type RegistrationStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "waitlisted";

export interface RegistrationDto {
  id: string;
  logtoSubject: string;
  eventId: string;
  participationRole: ParticipationRole;
  categoryId: string | null;
  subcategoryId: string | null;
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

export interface SchoolCityDto {
  settlement: string;
  region: string;
}

export interface ParticipantProfileDto {
  id: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  name: string | null;
  givenName: string | null;
  middleName: string | null;
  familyName: string | null;
  birthdate: string | null;
  gender: string | null;
  githubUsername: string | null;
  discordId: string | null;
  avatar: string | null;
  customData: Record<string, unknown>;
}

export interface Principal {
  type: "user" | "service";
  subject: string;
  scopes: string[];
  clientId?: string;
}

export interface EventParticipant {
  registration: RegistrationDto;
  participant: ParticipantProfileDto | null;
}

// ---- Select option metadata (labels + category color mapping) ----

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

// Cycle categories through the five brand colors.
export const CATEGORY_COLORS = [
  "var(--brand-blue)",
  "var(--brand-red)",
  "var(--brand-green)",
  "var(--brand-gold)",
  "var(--brand-purple)",
] as const;
