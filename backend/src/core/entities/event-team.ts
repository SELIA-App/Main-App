import { z } from "zod";

/**
 * One Team member of an event: a Logto account added by hand. Being on the
 * team grants no permission (ADR 0009).
 */
export const eventTeamMemberSchema = z.object({
  eventId: z.uuid(),
  memberSubject: z.string().min(1),
  /** Logto subject of whoever added them. */
  addedBy: z.string(),
  createdAt: z.date(),
});
export type EventTeamMember = z.infer<typeof eventTeamMemberSchema>;

/** One of our Logto roles (a User role carrying a permission of our API resource). */
export const teamRoleSchema = z.object({
  /** The Logto role id. */
  id: z.string(),
  name: z.string(),
  permissions: z.array(z.string()),
});
export type TeamRole = z.infer<typeof teamRoleSchema>;

/** One of our roles as the team's role editor offers it to the caller. */
export const grantableRoleSchema = teamRoleSchema.extend({
  /** The caller may give and take it (see `canGrantPermission`). */
  grantable: z.boolean(),
});
export type GrantableRole = z.infer<typeof grantableRoleSchema>;

/** A Team member as the pickers and the team page see them. */
export const teamMemberViewSchema = z.object({
  subject: z.string(),
  /** From the Logto directory; null when the account is not known there. */
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  username: z.string().nullable(),
  /** Our roles only; empty is shown as „Без роля“. */
  roles: z.array(teamRoleSchema),
  /** The member holds a permission that makes them Staff (sees the Schedule and My tasks). */
  staff: z.boolean(),
  /** The member holds the bus escort's role (the one whose only permission is `logistics:boarding`). */
  escortRole: z.boolean(),
  /** The member has a registration for this event that is not cancelled. */
  registered: z.boolean(),
  /** How many of the event's Schedule entries they are an Owner of. */
  ownerOf: z.number().int(),
  /** The coach of the event they escort, if any. */
  escortOf: z.string().nullable(),
});
export type TeamMemberView = z.infer<typeof teamMemberViewSchema>;

/** An account found when adding to the team. */
export const teamCandidateSchema = z.object({
  subject: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  username: z.string().nullable(),
  inTeam: z.boolean(),
});
export type TeamCandidate = z.infer<typeof teamCandidateSchema>;

export const teamCandidatesQuerySchema = z.object({
  q: z.string().trim().min(3, "Въведете поне 3 знака").max(100),
});

/** The member's roles of ours after the change; the others are left as they are. */
export const setTeamMemberRolesBodySchema = z.object({
  roleIds: z.array(z.string().min(1)).max(50),
});
export type SetTeamMemberRolesBody = z.infer<typeof setTeamMemberRolesBodySchema>;

export const addTeamMembersBodySchema = z.object({
  subjects: z.array(z.string().min(1)).min(1).max(200),
});
export type AddTeamMembersBody = z.infer<typeof addTeamMembersBodySchema>;
