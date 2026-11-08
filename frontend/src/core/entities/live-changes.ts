import type { CallStatus, PaymentStatus } from "./accommodation";
import type { TurnInParticipationDto } from "./participant-list";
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

/** One registration's certificate flags and whether they came (the Registry). */
export interface CertificateChangeDto {
  registrationId: string;
  active: boolean;
  certificateWritten: boolean;
  handwrittenCertificate: boolean;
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
}

/**
 * One passenger's boarding, „Няма да дойде“, Logistics' call and transport paid
 * on the bus, with their coach.
 */
export interface BoardingChangeDto {
  registrationId: string;
  active: boolean;
  busId: string | null;
  boardedAt: string | null;
  willAttend: boolean;
  logisticsCallStatus: CallStatus;
  transportOnBusStatus: PaymentStatus | null;
  /** The answers given at registration. */
  payment: Payment | null;
  /** „Недовършена регистрация“. */
  incomplete: boolean;
}
