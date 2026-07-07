import type { ParticipantProfileDto, Principal } from "../../entities";

export interface MeGateway {
  getPrincipal(): Promise<Principal>;
  /** Logto profile of the caller; null if not resolvable. */
  getProfile(): Promise<ParticipantProfileDto | null>;
}
