import type {
  AccountLinkingOptions,
  ParticipantProfileDto,
  PatchParticipantProfileFields,
  Principal,
} from "../../entities";

export interface MeGateway {
  getPrincipal(): Promise<Principal>;
  /** Logto profile of the caller; null if not resolvable. */
  getProfile(): Promise<ParticipantProfileDto | null>;
  /**
   * Whether social linking is enabled + which connectors to offer. Served by
   * the backend (same origin) since Logto's `.well-known` config isn't
   * CORS-readable from the browser.
   */
  getAccountLinking(): Promise<AccountLinkingOptions>;
  patchFields(fields: PatchParticipantProfileFields): Promise<boolean>;
}
