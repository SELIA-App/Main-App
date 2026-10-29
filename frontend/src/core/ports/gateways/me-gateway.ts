import type {
  AccountLinkingOptions,
  ParticipantProfileDto,
  PatchParticipantProfileFields,
  MeSummary,
  PortalSchedule,
  Principal,
} from "../../entities";

export interface MeGateway {
  getPrincipal(): Promise<Principal>;
  /** The principal together with the active-contest hint (`GET /me`). */
  getMe(): Promise<MeSummary>;
  /** The Portal Schedule of an event; null while it is not available to the caller (404). */
  getPortalSchedule(eventId: string): Promise<PortalSchedule | null>;
  /** Logto profile of the caller; null if not resolvable. */
  getProfile(): Promise<ParticipantProfileDto | null>;
  /**
   * Whether social linking is enabled + which connectors to offer. Served by
   * the backend (same origin) since Logto's `.well-known` config isn't
   * CORS-readable from the browser.
   */
  getAccountLinking(): Promise<AccountLinkingOptions>;
  /**
   * Fills in personal details that are still missing. Details that are already
   * set can't be changed (rejected with a user-facing error).
   */
  patchFields(fields: PatchParticipantProfileFields): Promise<void>;
  /** Stores the subject a teacher teaches (written server-side to Logto). */
  setTeacherSubject(teacherSubject: string): Promise<void>;
  /** The caller's 5-digit participant code; null before their first registration. */
  getParticipantCode(): Promise<string | null>;
}
