import { z } from "zod";
import { teamRoleSchema } from "./event-team";

/**
 * Our roles given and taken from the backoffice (ADR 0010): on a Team
 * member's row and on the System's „Потребители с роли“.
 */

/** A role named by id and name, so the request alone says what changed. */
export const roleRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});
export type RoleRef = z.infer<typeof roleRefSchema>;

/** The roles to give and to take; one role may not be in both. */
export const roleChangeBodySchema = z
  .object({
    add: z.array(roleRefSchema).max(50),
    remove: z.array(roleRefSchema).max(50),
  })
  .refine(
    (body) => !body.add.some((role) => body.remove.some((r) => r.id === role.id)),
    { message: "Една роля не може да се дава и отнема едновременно" },
  );
export type RoleChangeBody = z.infer<typeof roleChangeBodySchema>;

/** An account with the roles of ours it holds (none for a search hit without). */
export const roleHolderSchema = z.object({
  subject: z.string(),
  name: z.string().nullable(),
  givenName: z.string().nullable(),
  familyName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  username: z.string().nullable(),
  roles: z.array(teamRoleSchema),
});
export type RoleHolder = z.infer<typeof roleHolderSchema>;

export const accountSearchQuerySchema = z.object({
  q: z.string().trim().min(3, "Въведете поне 3 знака").max(100),
});
