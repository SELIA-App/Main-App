import {
  DomainError,
  type AccountNamesBody,
  type DirectoryRole,
  type GrantableRole,
  type ParticipantDirectory,
  type ParticipantProfile,
  type RoleChangeBody,
  type RoleHolder,
} from "../../core";

/**
 * Our roles given and taken from the backoffice (ADR 0010). Who may change
 * which role is the caller's to decide; the change itself is the same on the
 * team page and on „Потребители с роли“.
 */

/** A role id that is not one of ours, or a name that is not that role's. */
export class RoleNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Ролята не е намерена");
  }
}

/** A role the caller may not give or take. */
export class RoleNotGrantableError extends DomainError {
  readonly status = 403 as const;
  constructor(name: string) {
    super(`Нямате право да давате или отнемате ролята „${name}“`);
  }
}

/** Nobody changes their own roles here, so nobody locks themselves out. */
export class OwnRolesError extends DomainError {
  readonly status = 403 as const;
  constructor() {
    super("Собствените си роли не можете да променяте");
  }
}

/**
 * Gives the roles in `add` the account lacks and takes those in `remove` it
 * holds. Every role is checked before anything changes: it must be ours, by
 * id and name, and one `mayChange` allows.
 */
export async function changeRolesFn(
  payload: RoleChangeBody & {
    subject: string;
    actor: string;
    mayChange: (role: DirectoryRole) => boolean;
  },
  dependencies: {
    participantDirectory: Pick<
      ParticipantDirectory,
      "listRoles" | "assignRole" | "removeRole"
    >;
  },
): Promise<void> {
  if (payload.subject === payload.actor) throw new OwnRolesError();
  const { participantDirectory } = dependencies;
  const roles = new Map(
    (await participantDirectory.listRoles()).map((role) => [role.id, role]),
  );
  const resolve = (ref: { id: string; name: string }) => {
    const role = roles.get(ref.id);
    if (!role || role.name !== ref.name) throw new RoleNotFoundError();
    return role;
  };
  const holds = (role: DirectoryRole) => role.subjects.includes(payload.subject);
  const toAdd = payload.add.map(resolve).filter((role) => !holds(role));
  const toRemove = payload.remove.map(resolve).filter(holds);
  const refused = [...toAdd, ...toRemove].find((role) => !payload.mayChange(role));
  if (refused) throw new RoleNotGrantableError(refused.name);
  for (const role of toAdd) {
    await participantDirectory.assignRole(payload.subject, role.id);
  }
  for (const role of toRemove) {
    await participantDirectory.removeRole(payload.subject, role.id);
  }
}

const holder = (
  profile: Pick<
    ParticipantProfile,
    "id" | "name" | "givenName" | "familyName" | "email" | "phone" | "username"
  >,
  roles: DirectoryRole[],
): RoleHolder => ({
  subject: profile.id,
  name: profile.name,
  givenName: profile.givenName,
  familyName: profile.familyName,
  email: profile.email,
  phone: profile.phone,
  username: profile.username,
  roles: roles
    .filter((role) => role.subjects.includes(profile.id))
    .map(({ id, name, permissions }) => ({ id, name, permissions })),
});

const unknown = (subject: string) => ({
  id: subject,
  name: null,
  givenName: null,
  familyName: null,
  email: null,
  phone: null,
  username: null,
});

const byName = (a: RoleHolder, b: RoleHolder) =>
  (a.name ?? a.subject).localeCompare(b.name ?? b.subject, "bg");

/** Every account holding a role of ours, by name. */
export async function listRoleHoldersFn(dependencies: {
  participantDirectory: Pick<
    ParticipantDirectory,
    "listRoles" | "ensureAllIds" | "findById"
  >;
}): Promise<RoleHolder[]> {
  const { participantDirectory } = dependencies;
  const roles = await participantDirectory.listRoles();
  const subjects = [...new Set(roles.flatMap((role) => role.subjects))];
  await participantDirectory.ensureAllIds(subjects);
  const profiles = await Promise.all(
    subjects.map((subject) => participantDirectory.findById(subject)),
  );
  return subjects
    .map((subject, i) => holder(profiles[i] ?? unknown(subject), roles))
    .sort(byName);
}

/** One account with its roles of ours (unknown to Logto: no names). */
export async function findRoleHolderFn(
  payload: { subject: string },
  dependencies: {
    participantDirectory: Pick<ParticipantDirectory, "listRoles" | "findById">;
  },
): Promise<RoleHolder> {
  const [roles, profile] = await Promise.all([
    dependencies.participantDirectory.listRoles(),
    dependencies.participantDirectory.findById(payload.subject),
  ]);
  return holder(profile ?? unknown(payload.subject), roles);
}

/** Our roles by name, every one marked `grantable` (System: all may be given). */
export async function listAllRolesFn(dependencies: {
  participantDirectory: Pick<ParticipantDirectory, "listRoles">;
}): Promise<GrantableRole[]> {
  return (await dependencies.participantDirectory.listRoles())
    .map(({ id, name, permissions }) => ({ id, name, permissions, grantable: true }))
    .sort((a, b) => a.name.localeCompare(b.name, "bg"));
}

/** Any accounts by name, username, e-mail or phone, at most 20, with their roles. */
export async function searchRoleAccountsFn(
  payload: { query: string },
  dependencies: {
    participantDirectory: Pick<ParticipantDirectory, "listRoles" | "searchAccounts">;
  },
): Promise<RoleHolder[]> {
  const [found, roles] = await Promise.all([
    dependencies.participantDirectory.searchAccounts(payload.query, 20),
    dependencies.participantDirectory.listRoles(),
  ]);
  return found.map((profile) => holder(profile, roles)).sort(byName);
}

/** No such account in Logto. */
export class AccountNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Профилът не е намерен");
  }
}

/**
 * Corrects an account's two names; the name shown everywhere is made from
 * them again, with a middle name the account has kept between them.
 */
export async function renameAccountFn(
  payload: AccountNamesBody & { subject: string },
  dependencies: {
    participantDirectory: Pick<
      ParticipantDirectory,
      "findById" | "findByIdFresh" | "renameById"
    >;
  },
): Promise<void> {
  const { participantDirectory } = dependencies;
  // The middle name as it is now, not as cached.
  const profile = await (participantDirectory.findByIdFresh
    ? participantDirectory.findByIdFresh(payload.subject)
    : participantDirectory.findById(payload.subject));
  if (!profile) throw new AccountNotFoundError();
  const { givenName, familyName } = payload;
  const name = [givenName, profile.middleName, familyName].filter(Boolean).join(" ");
  const renamed = await participantDirectory.renameById(payload.subject, {
    name,
    givenName,
    familyName,
  });
  if (!renamed) throw new AccountNotFoundError();
}
