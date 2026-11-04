/**
 * A participant profile as owned by Logto (the source of truth). This is a
 * read-model fetched on demand — never persisted here as authoritative data.
 * Consumers needing participant data read it through this port (or from Logto
 * directly); the registration service must not proxy or duplicate it.
 *
 * Fields mirror the legacy `AccountMetadata` (now owned by Logto): phone is the
 * identifier, names/DOB/sex are profile data, and github/discord come from the
 * social connector identities.
 */
export interface ParticipantProfile {
  /** Logto user id (matches the token subject). */
  id: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  /** Display name, plus the split name parts when available. */
  name: string | null;
  givenName: string | null;
  middleName: string | null;
  familyName: string | null;
  /** ISO date string (OIDC `birthdate`). */
  birthdate: string | null;
  /** OIDC `gender` (the legacy `sex`). */
  gender: string | null;
  githubUsername: string | null;
  discordId: string | null;
  avatar: string | null;
  /** Extended/custom fields stored on the Logto user. */
  customData: Record<string, unknown>;
}

/** A complete Logto account directory entry, including account age and staff status. */
export interface DirectoryAccount extends ParticipantProfile {
  /** When the Logto account was created. */
  createdAt: Date;
  /** True when the user holds at least one Logto user role (staff). */
  hasRole: boolean;
}

/**
 * One of our roles: a Logto User role that carries at least one permission of
 * the registration API resource, with the accounts holding it.
 */
export interface DirectoryRole {
  id: string;
  name: string;
  /** Only the permissions of our API resource. */
  permissions: string[];
  subjects: string[];
}

export interface PatchParticipantProfileFields {
  givenName?: string | undefined;
  middleName?: string | undefined;
  familyName?: string | undefined;
  birthdate?: string | undefined;
  gender?: "male" | "female" | undefined;
}

/** An exact e-mail and/or phone, as typed at a desk. */
export interface ExactParticipantIdentifier {
  email?: string | undefined;
  phone?: string | undefined;
}

/** A new account that signs in with a password (a Team member or a juror). */
export interface CreateSignInAccountInput {
  email: string;
  phone: string;
  givenName: string;
  familyName: string;
  password: string;
}

export interface CreateParticipantAccountInput {
  email: string;
  phone: string;
  /** The two names at least; a coach Substitution has only those (ADR 0011). */
  profile: PatchParticipantProfileFields & { givenName: string; familyName: string };
}

/**
 * Reads participant identity/profile data from the source of truth (Logto),
 * keeping the ownership an implementation detail behind this interface.
 */
export interface ParticipantDirectory {
  ensureAllIds(subjects: string[], batchSize?: number): Promise<void>;
  findById(subject: string): Promise<ParticipantProfile | null>;
  /** Bypasses any cached profile so registration checks see the latest data. */
  findByIdFresh?(subject: string): Promise<ParticipantProfile | null>;
  /**
   * All users whose roles grant the given API scope (e.g. `scoring:jury` to
   * list judges). Resolved via the Management API's roles → scopes → users.
   */
  listByScope(scopeName: string): Promise<ParticipantProfile[]>;
  /**
   * All users whose roles grant at least one of the given scopes, resolved
   * with one pass over the roles and their scopes (cheaper than one
   * `listByScope` per scope).
   */
  listByAnyScope(scopeNames: readonly string[]): Promise<ParticipantProfile[]>;
  /** Our roles (see `DirectoryRole`), each with the accounts holding it. */
  listRoles(): Promise<DirectoryRole[]>;
  /** Gives the account one more role; the roles it already has are kept. */
  assignRole(subject: string, roleId: string): Promise<void>;
  /** Takes one role from the account; its other roles are kept. */
  removeRole(subject: string, roleId: string): Promise<void>;
  /** Accounts whose name, username, e-mail or phone contains `query`, at most `limit`. */
  searchAccounts(query: string, limit: number): Promise<ParticipantProfile[]>;
  /** Every Logto user account, with creation time and whether it holds any user role. */
  listAccounts(): Promise<DirectoryAccount[]>;
  /**
   * The one account whose e-mail or phone equals the given value exactly, or
   * null. Throws when the e-mail and the phone belong to different accounts.
   */
  lookupByExactIdentifier(
    query: ExactParticipantIdentifier,
  ): Promise<ParticipantProfile | null>;
  /** Every account whose e-mail or phone equals one of the given values exactly. */
  findByIdentifiers(
    query: ExactParticipantIdentifier,
  ): Promise<ParticipantProfile[]>;
  /**
   * Creates an account that signs in with `password`. Never reuses an
   * existing one: a taken e-mail or phone is an `InvalidDirectoryInputError`.
   */
  createSignInAccount(input: CreateSignInAccountInput): Promise<ParticipantProfile>;
  /**
   * Creates a sign-in account for a participant registered at a desk (staff
   * never change the e-mail or phone afterwards). When Logto already has the
   * e-mail or phone, that account is reused and `created` is false.
   */
  createUser(
    input: CreateParticipantAccountInput,
  ): Promise<{ profile: ParticipantProfile; created: boolean }>;
  patchById(subject: string, fields: PatchParticipantProfileFields): Promise<boolean>;
  /**
   * Sets the display name and the given and family name in the profile (its
   * other fields are kept). Returns false when the user doesn't exist.
   */
  renameById(
    subject: string,
    names: { name: string; givenName: string; familyName: string },
  ): Promise<boolean>;
  /**
   * Merges the given top-level keys into the user's `customData` (other keys
   * are kept). Returns false when the user doesn't exist.
   */
  mergeCustomData(
    subject: string,
    data: Record<string, unknown>,
  ): Promise<boolean>;
}
