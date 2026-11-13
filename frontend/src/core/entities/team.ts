import type { ActiveWorkDeclaration } from "./work-declaration";

/**
 * The Event team (`GET /events/:eventId/team`): the accounts the Organizer adds
 * by hand to one event. Mirrors `backend/src/core/entities/event-team.ts`.
 */

/** One of our Logto roles with the permissions it carries. */
export interface TeamRole {
  /** The Logto role id. */
  id: string;
  name: string;
  permissions: string[];
}

/** One of our roles in the role editor (`GET /events/:eventId/team/roles`). */
export interface GrantableRole extends TeamRole {
  /** The caller may give and take it. */
  grantable: boolean;
}

export interface TeamMember {
  subject: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  username: string | null;
  /** Our roles only; none is shown as „Без роля“. */
  roles: TeamRole[];
  /** Holds a permission that shows the Schedule and My tasks. */
  staff: boolean;
  /** Holds the role „Придружител автобус“. */
  escortRole: boolean;
  /** Has a registration for this event that is not cancelled. */
  registered: boolean;
  /** How many live Schedule entries they are an Owner of. */
  ownerOf: number;
  /** The coach they escort, if any. */
  escortOf: string | null;
  /** Their active Work declarations, by name. */
  workDeclarations: ActiveWorkDeclaration[];
}

/** An account found when adding to the team. */
export interface TeamCandidate {
  subject: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  username: string | null;
  inTeam: boolean;
}

/** A person's display name, falling back to their contacts. */
export const teamMemberName = (
  person: Pick<TeamMember, "name" | "username" | "email" | "phone" | "subject">,
): string =>
  person.name ?? person.username ?? person.email ?? person.phone ?? person.subject;
