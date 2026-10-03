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
  primaryPhone: string | null;
  identities: LinkedIdentity[];
}

export interface EmptyAccountDto {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  givenName: string | null;
  middleName: string | null;
  familyName: string | null;
  createdAt: string;
}

export type AccountIdentifierType = "email" | "phone";

/** Supported values for the participant's standard Logto profile gender. */
export type ParticipantGender = "male" | "female";

/** Logto stores phone identifiers as country-code-prefixed digits without `+`. */
export function toLogtoIdentifierValue({
  type,
  value,
}: {
  type: AccountIdentifierType;
  value: string;
}): string {
  const trimmed = value.trim();
  return type === "phone" ? trimmed.replace(/^\+/, "") : trimmed;
}

/**
 * Canonical representation used only when comparing identifiers in the UI.
 * Email identifiers are case-insensitive, while Logto stores phone identifiers
 * as digits without a leading `+`.
 */
export function toComparableIdentifierValue({
  type,
  value,
}: {
  type: AccountIdentifierType;
  value: string;
}): string {
  const normalized = toLogtoIdentifierValue({ type, value });
  return type === "email" ? normalized.toLowerCase() : normalized;
}

/** Whether two identifier values resolve to the same Logto identifier. */
export function areIdentifierValuesEqual({
  type,
  first,
  second,
}: {
  type: AccountIdentifierType;
  first: string;
  second: string;
}): boolean {
  return (
    toComparableIdentifierValue({ type, value: first }) ===
    toComparableIdentifierValue({ type, value: second })
  );
}

/**
 * Whether self-service linking is usable + the connectors to offer. Served by
 * the registration backend (same origin) rather than read from Logto's
 * non-CORS `.well-known` config directly.
 */
export interface AccountLinkingOptions {
  available: boolean;
  connectors: SocialConnectorInfo[];
}

export interface PatchParticipantProfileFields {
  givenName?: string | undefined;
  middleName?: string | undefined;
  familyName?: string | undefined;
  birthdate?: string | undefined;
  gender?: ParticipantGender | undefined;
}
