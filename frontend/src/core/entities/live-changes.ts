import type { CallStatus, PaymentStatus } from "./accommodation";
import type { TurnInParticipationDto } from "./participant-list";
import type { CertificateStatus } from "./participation";
import type { Payment } from "./registration";

/**
 * What a desk polls instead of reloading the participant list: only the rows
 * changed since its last poll (`cursor` → the next `since`). Mirrors
 * `backend/src/core/entities/live-changes.ts`.
 */
export interface LiveChangesDto<T> {
  cursor: string;
  changes: T[];
  /**
   * Boarding and the Registry: a fingerprint of who is in which travel group
   * and of each group's name and note. When it changes the list is reloaded.
   */
  travelGroupsVersion?: string;
}

/**
 * One registration's work submission, arrival and „Няма да дойде“; `active`
 * false once cancelled.
 */
export interface TurnInChangeDto {
  registrationId: string;
  active: boolean;
  /** The main participation's turn-in. */
  turnedInAt: string | null;
  /** Every participation, the main one first, each turned in on its own. */
  participations: TurnInParticipationDto[];
  /** The Registry recorded the arrival. */
  attended: boolean;
  /** False: marked „Няма да дойде“, so nothing can be turned in or scored. */
  willAttend: boolean;
}

/** A participation's written mark, as the certificates page polls it. */
export interface CertificateChangeParticipationDto {
  id: string;
  isMain: boolean;
  categoryId: string | null;
  subcategoryId: string | null;
  certificateStatus: CertificateStatus;
}

/** One registration's certificates, per participation, and whether they came (the Registry). */
export interface CertificateChangeDto {
  registrationId: string;
  active: boolean;
  /** Every participation, the main one first. */
  participations: CertificateChangeParticipationDto[];
  attended: boolean;
}

/** One participant's presence as the Registry works with it, with their coach. */
export interface RegistryChangeDto {
  registrationId: string;
  active: boolean;
  busId: string | null;
  willAttend: boolean;
  boardedAt: string | null;
  arrivedAt: string | null;
  note: string | null;
  /** The answers given at registration. */
  payment: Payment | null;
  /** „Недовършена регистрация“. */
  incomplete: boolean;
  additionalCategories: { participationId: string; categoryId: string; name: string }[];
}

/** One registration's categories, as the „Допълнителни категории“ screen shows them. */
export interface AdditionalCategoryChangeDto {
  registrationId: string;
  active: boolean;
  /** The main category. */
  categoryId: string | null;
  additionalCategories: { participationId: string; categoryId: string; name: string }[];
}

/**
 * One passenger's boarding, „Няма да дойде“, Logistics' call and transport
 * payment, with their coach.
 */
export interface BoardingChangeDto {
  registrationId: string;
  active: boolean;
  busId: string | null;
  boardedAt: string | null;
  willAttend: boolean;
  logisticsCallStatus: CallStatus;
  /** Transport, paid in advance at the desks or on the bus. */
  transportStatus: PaymentStatus | null;
  /** The answers given at registration. */
  payment: Payment | null;
  /** „Недовършена регистрация“. */
  incomplete: boolean;
}
