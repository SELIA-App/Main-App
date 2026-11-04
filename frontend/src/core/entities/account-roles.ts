import type { TeamRole } from "./team";

/**
 * Our roles given and taken from the backoffice (ADR 0010). Mirrors
 * `backend/src/core/entities/account-roles.ts`.
 */

/** A role named by id and name, so the request alone says what changed. */
export interface RoleRef {
  id: string;
  name: string;
}

export interface RoleChange {
  add: RoleRef[];
  remove: RoleRef[];
}

/** An account with the roles of ours it holds. */
export interface RoleHolder {
  subject: string;
  name: string | null;
  givenName: string | null;
  familyName: string | null;
  email: string | null;
  phone: string | null;
  username: string | null;
  roles: TeamRole[];
}

/** An account's two names, corrected on „Потребители с роли“. */
export interface AccountNames {
  givenName: string;
  familyName: string;
}
