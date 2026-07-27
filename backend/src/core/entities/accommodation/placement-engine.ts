import type { ParticipationRole, TransportationType } from "../registration";
import type { PlacementSource } from "./placement";

/**
 * Inputs to the placement engine (`app/accommodation/computePlacement.ts`).
 *
 * These are plain interfaces, not Zod schemas: the engine is a pure function
 * over an in-memory snapshot assembled by a use-case, never over request data,
 * so there is nothing to validate at this boundary. Same rationale as
 * `EngineCriterion`/`EngineScore` in the scoring engine.
 */

/** One person in a travel group, reduced to what placement actually needs. */
export interface PlacementMember {
  registrationId: string;
  participationRole: ParticipationRole;
  /** They need a bed from us — `accommodationType === "organized"`. */
  needsAccommodation: boolean;
  /** `null` or `"personal"` means they need no coach seat. */
  transportationType: TransportationType | null;
  /** Whether they already occupy a room — used to count what a move would clear. */
  hasRoomAssignment: boolean;
}

export interface PlacementGroupInput {
  travelGroupId: string;
  name: string;
  members: PlacementMember[];
}

export interface PlacementHotelInput {
  eventHotelId: string;
  hotelName: string;
  /** `null` = unbounded (the legacy tool treated Alpha this way). */
  capacity: number | null;
  /** Admin-declared preference order; hotels are filled in this order. */
  position: number;
}

export interface PlacementBusInput {
  busId: string;
  name: string;
  capacity: number | null;
  /** Only `organized_*` values can seat anyone. */
  transportationType: TransportationType;
}

export interface ExistingPlacementInput {
  travelGroupId: string;
  eventHotelId: string;
  source: PlacementSource;
  pinned: boolean;
}

export interface ExistingBusAssignmentInput {
  registrationId: string;
  busId: string;
  source: PlacementSource;
  pinned: boolean;
}

/** Everything the engine reads. Assembled per event, then handed over whole. */
export interface PlacementSnapshot {
  hotels: PlacementHotelInput[];
  groups: PlacementGroupInput[];
  buses: PlacementBusInput[];
  existingPlacements: ExistingPlacementInput[];
  existingBusAssignments: ExistingBusAssignmentInput[];
}
