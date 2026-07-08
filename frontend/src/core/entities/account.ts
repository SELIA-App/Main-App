/** Editability of an Account Center field, as reported by Logto. */
export type FieldPermission = "Off" | "ReadOnly" | "Edit";

/**
 * The subset of Logto's Account Center config the SPA cares about. Read from
 * the unauthenticated `/.well-known/account-center` endpoint to decide whether
 * self-service linking is available at all — if the Account API is disabled or
 * social identities aren't editable, the UI degrades to a read-only notice.
 */
export interface AccountCenterConfig {
  enabled: boolean;
  social: FieldPermission;
}

/** A social connector offered by this Logto tenant (from the sign-in experience). */
export interface SocialConnectorInfo {
  /** Connector instance id — what the link flow passes as `connectorId`. */
  id: string;
  /** Stable identity key (e.g. `github`, `discord`); how identities are keyed. */
  target: string;
  name: string;
  logo: string;
  logoDark?: string;
}

/** A social identity already linked to the current user. */
export interface LinkedIdentity {
  target: string;
  userId: string;
  details?: Record<string, unknown>;
}

/** The current user's account, reduced to what the linking UI needs. */
export interface AccountSummary {
  hasPassword: boolean;
  primaryEmail: string | null;
  identities: LinkedIdentity[];
}
