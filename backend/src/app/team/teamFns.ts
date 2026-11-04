import {
  DomainError,
  STAFF_MAKING_PERMISSIONS,
  canGrantPermission,
  type BusRepository,
  type DirectoryRole,
  type EventRepository,
  type EventTeamRepository,
  type ParticipantDirectory,
  type RegistrationRepository,
  type ScheduleEntryOwnerRepository,
  type ScheduleEntryRepository,
  type ScheduleRepository,
  type CreateSignInAccountBody,
  type GrantableRole,
  type SignInCredentials,
  type TeamCandidate,
  type TeamMemberView,
} from "../../core";
import { createSignInAccountFn } from "../shared/signInAccountFns";

/**
 * The Event team (ADR 0009): the accounts the Organizer adds by hand to one
 * event. Owners and escorts are chosen from it; being on it grants nothing.
 */

export class TeamEventNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Събитието не е намерено");
  }
}

/** A subject to add is not a Logto account. */
export class TeamAccountNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Акаунтът не е намерен");
  }
}

/** A member is still an Owner or an escort in the event. */
export class TeamMemberInUseError extends DomainError {
  readonly status = 409 as const;
  constructor(uses: string[]) {
    super(`Членът не може да бъде махнат от екипа: ${uses.join("; ")}`);
  }
}

/** The account to change is not on the event's team. */
export class TeamMemberNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor() {
    super("Човекът не е в екипа на събитието");
  }
}

/** A role id that is not one of our roles. */
export class TeamRoleNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Ролята не е намерена");
  }
}

/** A role the caller may not give or take. */
export class TeamRoleNotGrantableError extends DomainError {
  readonly status = 403 as const;
  constructor(name: string) {
    super(`Нямате право да давате или отнемате ролята „${name}“`);
  }
}

/** The role of ours whose only permission is `permission`, if there is one. */
export function findRoleWithOnly(
  roles: readonly DirectoryRole[],
  permission: string,
): DirectoryRole | null {
  return (
    roles.find(
      (role) => role.permissions.length === 1 && role.permissions[0] === permission,
    ) ?? null
  );
}

/** The bus escort's role: the one of ours whose only permission is `logistics:boarding`. */
export function findEscortRole(
  roles: readonly DirectoryRole[],
): DirectoryRole | null {
  return findRoleWithOnly(roles, "logistics:boarding");
}

const STAFF = new Set<string>(STAFF_MAKING_PERMISSIONS);

const isActive = (status: string) => !status.startsWith("cancelled");

const byName = (a: { name: string | null; subject: string }, b: typeof a) =>
  (a.name ?? a.subject).localeCompare(b.name ?? b.subject, "bg");

export interface TeamDependencies {
  eventRepository: Pick<EventRepository, "get">;
  eventTeamRepository: EventTeamRepository;
  registrationRepository: Pick<RegistrationRepository, "listByEvent">;
  scheduleRepository: Pick<ScheduleRepository, "findByEvent">;
  scheduleEntryRepository: Pick<ScheduleEntryRepository, "listBySchedule">;
  scheduleEntryOwnerRepository: Pick<ScheduleEntryOwnerRepository, "listByEntries">;
  busRepository: Pick<BusRepository, "listByEvent">;
  participantDirectory: Pick<
    ParticipantDirectory,
    "ensureAllIds" | "findById" | "listRoles" | "searchAccounts"
  >;
}

async function requireEvent(
  eventId: string,
  dependencies: Pick<TeamDependencies, "eventRepository">,
): Promise<void> {
  if (!(await dependencies.eventRepository.get(eventId))) {
    throw new TeamEventNotFoundError();
  }
}

/** The subjects on the event's team. */
export async function teamSubjects(
  eventId: string,
  dependencies: { eventTeamRepository: Pick<EventTeamRepository, "listByEvent"> },
): Promise<Set<string>> {
  const members = await dependencies.eventTeamRepository.listByEvent(eventId);
  return new Set(members.map((member) => member.memberSubject));
}

/** How many live entries each subject owns, and the coach each one escorts. */
async function assignments(
  eventId: string,
  dependencies: Pick<
    TeamDependencies,
    | "scheduleRepository"
    | "scheduleEntryRepository"
    | "scheduleEntryOwnerRepository"
    | "busRepository"
  >,
): Promise<{ ownerOf: Map<string, number>; escortOf: Map<string, string> }> {
  const schedule = await dependencies.scheduleRepository.findByEvent(eventId);
  const entries = schedule
    ? (await dependencies.scheduleEntryRepository.listBySchedule(schedule.id))
        .filter((entry) => !entry.withdrawnAt)
    : [];
  const owners = await dependencies.scheduleEntryOwnerRepository.listByEntries(
    entries.map((entry) => entry.id),
  );
  const ownerOf = new Map<string, number>();
  for (const owner of owners) {
    ownerOf.set(owner.ownerSubject, (ownerOf.get(owner.ownerSubject) ?? 0) + 1);
  }
  const escortOf = new Map<string, string>();
  for (const bus of await dependencies.busRepository.listByEvent(eventId)) {
    for (const subject of bus.escortSubjects ?? []) escortOf.set(subject, bus.name);
  }
  return { ownerOf, escortOf };
}

/** The event's team with each member's roles and assignments, by name. */
export async function listTeamFn(
  payload: { eventId: string },
  dependencies: TeamDependencies,
): Promise<TeamMemberView[]> {
  await requireEvent(payload.eventId, dependencies);
  const members = await dependencies.eventTeamRepository.listByEvent(
    payload.eventId,
  );
  if (members.length === 0) return [];
  const subjects = members.map((member) => member.memberSubject);
  const { participantDirectory } = dependencies;
  const [roles, registrations, uses] = await Promise.all([
    participantDirectory.listRoles(),
    dependencies.registrationRepository.listByEvent(payload.eventId),
    assignments(payload.eventId, dependencies),
    participantDirectory.ensureAllIds(subjects),
  ]);
  const registered = new Set(
    registrations
      .filter((registration) => isActive(registration.status))
      .map((registration) => registration.logtoSubject),
  );
  const escortRole = findEscortRole(roles);

  const views = await Promise.all(
    subjects.map(async (subject): Promise<TeamMemberView> => {
      const profile = await participantDirectory.findById(subject);
      const held = roles.filter((role) => role.subjects.includes(subject));
      return {
        subject,
        name: profile?.name ?? null,
        email: profile?.email ?? null,
        phone: profile?.phone ?? null,
        username: profile?.username ?? null,
        roles: held.map(({ id, name, permissions }) => ({ id, name, permissions })),
        staff: held.some((role) => role.permissions.some((p) => STAFF.has(p))),
        escortRole: escortRole ? escortRole.subjects.includes(subject) : false,
        registered: registered.has(subject),
        ownerOf: uses.ownerOf.get(subject) ?? 0,
        escortOf: uses.escortOf.get(subject) ?? null,
      };
    }),
  );
  return views.sort(byName);
}

const isGrantable = (scopes: readonly string[], role: Pick<DirectoryRole, "permissions">) =>
  role.permissions.every((permission) => canGrantPermission(scopes, permission));

/** Our roles, each marked whether the caller may give and take it; by name. */
export async function listTeamRolesFn(
  payload: { eventId: string; scopes: readonly string[] },
  dependencies: Pick<TeamDependencies, "eventRepository" | "participantDirectory">,
): Promise<GrantableRole[]> {
  await requireEvent(payload.eventId, dependencies);
  const roles = await dependencies.participantDirectory.listRoles();
  return roles
    .map(({ id, name, permissions }) => ({
      id,
      name,
      permissions,
      grantable: isGrantable(payload.scopes, { permissions }),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "bg"));
}

/**
 * Sets a member's roles of ours to `roleIds`: gives the missing ones and takes
 * the rest. Every role that changes must be one the caller may give or take;
 * the roles are the account's, so they apply in every event.
 */
export async function setTeamMemberRolesFn(
  payload: {
    eventId: string;
    subject: string;
    roleIds: string[];
    scopes: readonly string[];
  },
  dependencies: Pick<
    TeamDependencies,
    "eventRepository" | "eventTeamRepository"
  > & {
    participantDirectory: Pick<
      ParticipantDirectory,
      "listRoles" | "assignRole" | "removeRole"
    >;
  },
): Promise<void> {
  await requireEvent(payload.eventId, dependencies);
  if (!(await teamSubjects(payload.eventId, dependencies)).has(payload.subject)) {
    throw new TeamMemberNotFoundError();
  }
  const roles = await dependencies.participantDirectory.listRoles();
  const wanted = new Set(payload.roleIds);
  const known = new Set(roles.map((role) => role.id));
  if ([...wanted].some((id) => !known.has(id))) throw new TeamRoleNotFoundError();

  const changes = roles.filter(
    (role) => wanted.has(role.id) !== role.subjects.includes(payload.subject),
  );
  const refused = changes.find((role) => !isGrantable(payload.scopes, role));
  if (refused) throw new TeamRoleNotGrantableError(refused.name);
  for (const role of changes) {
    if (wanted.has(role.id)) {
      await dependencies.participantDirectory.assignRole(payload.subject, role.id);
    } else {
      await dependencies.participantDirectory.removeRole(payload.subject, role.id);
    }
  }
}

/**
 * Accounts to add, found by name, username, e-mail or phone. Those with a
 * registration for the event that is not cancelled are left out.
 */
export async function searchTeamCandidatesFn(
  payload: { eventId: string; query: string },
  dependencies: Pick<
    TeamDependencies,
    | "eventRepository"
    | "eventTeamRepository"
    | "registrationRepository"
    | "participantDirectory"
  >,
): Promise<TeamCandidate[]> {
  await requireEvent(payload.eventId, dependencies);
  const [found, registrations, team] = await Promise.all([
    dependencies.participantDirectory.searchAccounts(payload.query, 20),
    dependencies.registrationRepository.listByEvent(payload.eventId),
    teamSubjects(payload.eventId, dependencies),
  ]);
  const registered = new Set(
    registrations
      .filter((registration) => isActive(registration.status))
      .map((registration) => registration.logtoSubject),
  );
  return found
    .filter((profile) => !registered.has(profile.id))
    .map((profile) => ({
      subject: profile.id,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      username: profile.username,
      inTeam: team.has(profile.id),
    }))
    .sort(byName);
}

/** Adds accounts to the team; those already on it stay as they are. */
export async function addTeamMembersFn(
  payload: { eventId: string; subjects: string[]; actor: string },
  dependencies: Pick<
    TeamDependencies,
    "eventRepository" | "eventTeamRepository" | "participantDirectory"
  >,
): Promise<void> {
  await requireEvent(payload.eventId, dependencies);
  const subjects = [...new Set(payload.subjects)];
  await dependencies.participantDirectory.ensureAllIds(subjects);
  for (const subject of subjects) {
    if (!(await dependencies.participantDirectory.findById(subject))) {
      throw new TeamAccountNotFoundError();
    }
  }
  await dependencies.eventTeamRepository.add(
    payload.eventId,
    subjects,
    payload.actor,
  );
}

/**
 * Makes a sign-in account for someone who has none and puts them on the team.
 * Returns the credentials to hand over; the account gets no role.
 */
export async function createTeamAccountFn(
  payload: { eventId: string; input: CreateSignInAccountBody; actor: string },
  dependencies: Pick<TeamDependencies, "eventRepository" | "eventTeamRepository"> & {
    participantDirectory: Pick<
      ParticipantDirectory,
      "findByIdentifiers" | "createSignInAccount"
    >;
  },
): Promise<SignInCredentials> {
  await requireEvent(payload.eventId, dependencies);
  const credentials = await createSignInAccountFn(payload.input, dependencies);
  await dependencies.eventTeamRepository.add(
    payload.eventId,
    [credentials.subject],
    payload.actor,
  );
  return credentials;
}

/** Removes a member, refused while they are an Owner of a live entry or an escort. */
export async function removeTeamMemberFn(
  payload: { eventId: string; subject: string },
  dependencies: Pick<
    TeamDependencies,
    | "eventRepository"
    | "eventTeamRepository"
    | "scheduleRepository"
    | "scheduleEntryRepository"
    | "scheduleEntryOwnerRepository"
    | "busRepository"
  >,
): Promise<void> {
  await requireEvent(payload.eventId, dependencies);
  const { ownerOf, escortOf } = await assignments(payload.eventId, dependencies);
  const uses: string[] = [];
  const owned = ownerOf.get(payload.subject) ?? 0;
  if (owned > 0) uses.push(`отговорник в ${owned} ${owned === 1 ? "запис" : "записа"} от програмата`);
  const coach = escortOf.get(payload.subject);
  if (coach) uses.push(`придружител в автобус „${coach}“`);
  if (uses.length > 0) throw new TeamMemberInUseError(uses);
  await dependencies.eventTeamRepository.remove(payload.eventId, payload.subject);
}
