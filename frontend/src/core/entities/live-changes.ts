import type { PaymentStatus } from "./accommodation";

/**
 * What a desk polls instead of reloading the participant list: only the rows
 * changed since its last poll (`cursor` → the next `since`). Mirrors
 * `backend/src/core/entities/live-changes.ts`.
 */
export interface LiveChangesDto<T> {
  cursor: string;
  changes: T[];
}

/** One registration's work submission; `active` false once cancelled. */
export interface TurnInChangeDto {
  registrationId: string;
  active: boolean;
  turnedInAt: string | null;
}

/** One passenger's boarding and transport paid on the bus, with their coach. */
export interface BoardingChangeDto {
  registrationId: string;
  active: boolean;
  busId: string | null;
  boardedAt: string | null;
  transportOnBusStatus: PaymentStatus | null;
}
