import { describe, expect, test } from "bun:test";
import {
  addTeamMembersFn,
  changeTeamMemberRolesFn,
  findEscortRole,
  listTeamFn,
  listTeamRolesFn,
  removeTeamMemberFn,
  searchTeamCandidatesFn,
  TeamAccountNotFoundError,
  TeamEventNotFoundError,
  TeamMemberInUseError,
  TeamMemberNotFoundError,
  type TeamDependencies,
} from "../../src/app/team/teamFns";
import {
  OwnRolesError,
  RoleNotFoundError,
  RoleNotGrantableError,
} from "../../src/app/shared/roleFns";
import { canGrantPermission, type DirectoryRole, type EventTeamMember } from "../../src/core";

const EVENT = "event-1";

const ROLES: DirectoryRole[] = [
  { id: "r-org", name: "Организатор", permissions: ["events:admin", "schedule:admin"], subjects: ["org"] },
  { id: "r-jury", name: "Жури", permissions: ["scoring:jury"], subjects: ["juror"] },
  { id: "r-escort", name: "Придружител автобус", permissions: ["logistics:boarding"], subjects: ["escort"] },
];

function teamWorld(options: {
  team?: string[];
  known?: string[];
  owners?: { entryId: string; ownerSubject: string }[];
  withdrawn?: string[];
  escorts?: string[];
  registrations?: { logtoSubject: string; status: string }[];
  declarations?: object[];
  signatures?: object[];
} = {}) {
  let members: EventTeamMember[] = (options.team ?? []).map((memberSubject) => ({
    eventId: EVENT,
    memberSubject,
    addedBy: "org",
    createdAt: new Date(0),
  }));
  const known = new Set(options.known ?? ["org", "juror", "escort", "volunteer"]);
  const entryIds = [...new Set((options.owners ?? []).map((o) => o.entryId))];
  const dependencies: TeamDependencies = {
    eventRepository: { get: async (id: string) => (id === EVENT ? ({ id } as never) : null) },
    eventTeamRepository: {
      listByEvent: async () => [...members],
      add: async (eventId, subjects, addedBy) => {
        for (const memberSubject of subjects) {
          if (members.some((m) => m.memberSubject === memberSubject)) continue;
          members.push({ eventId, memberSubject, addedBy, createdAt: new Date(0) });
        }
      },
      remove: async (_eventId, subject) => {
        members = members.filter((m) => m.memberSubject !== subject);
      },
    },
    registrationRepository: {
      listByEvent: async () => (options.registrations ?? []) as never,
    },
    scheduleRepository: { findByEvent: async () => ({ id: "s1" }) as never },
    scheduleEntryRepository: {
      listBySchedule: async () =>
        entryIds.map((id) => ({
          id,
          withdrawnAt: options.withdrawn?.includes(id) ? new Date() : null,
        })) as never,
    },
    scheduleEntryOwnerRepository: {
      listByEntries: async (ids: string[]) =>
        (options.owners ?? []).filter((o) => ids.includes(o.entryId)) as never,
    },
    busRepository: {
      listByEvent: async () =>
        [{ id: "b1", name: "А1", escortSubjects: options.escorts ?? [] }] as never,
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async (id: string) =>
        known.has(id)
          ? ({ id, name: `Име ${id}`, email: `${id}@x.test`, phone: null, username: null } as never)
          : null,
      listRoles: async () => ROLES,
      searchAccounts: async () =>
        [...known].map((id) => ({ id, name: `Име ${id}`, email: null, phone: null, username: null })) as never,
    },
    workDeclarationRepository: {
      getAll: async () => (options.declarations ?? []) as never,
    },
    workDeclarationSignatureRepository: {
      getAll: async () => (options.signatures ?? []) as never,
    },
    clock: { now: () => new Date("2026-11-13T10:00:00Z") },
  };
  return { dependencies, members: () => members };
}

describe("listTeamFn", () => {
  test("shows our roles, Staff, the escort's role, a registration and assignments", async () => {
    const { dependencies } = teamWorld({
      team: ["volunteer", "org", "juror", "escort"],
      owners: [
        { entryId: "e1", ownerSubject: "org" },
        { entryId: "e2", ownerSubject: "org" },
        { entryId: "e3", ownerSubject: "org" },
      ],
      withdrawn: ["e3"],
      escorts: ["escort"],
      registrations: [
        { logtoSubject: "volunteer", status: "confirmed" },
        { logtoSubject: "juror", status: "cancelled_by_participant" },
      ],
    });
    const team = await listTeamFn({ eventId: EVENT }, dependencies);
    const by = Object.fromEntries(team.map((m) => [m.subject, m]));

    expect(team.map((m) => m.subject)).toEqual(["escort", "juror", "org", "volunteer"]);
    expect(by.org).toMatchObject({
      roles: [{ id: "r-org", name: "Организатор", permissions: ["events:admin", "schedule:admin"] }],
      staff: true,
      escortRole: false,
      ownerOf: 2,
      escortOf: null,
    });
    expect(by.juror).toMatchObject({ staff: false, registered: false });
    expect(by.escort).toMatchObject({ staff: true, escortRole: true, escortOf: "А1" });
    expect(by.volunteer).toMatchObject({ roles: [], staff: false, registered: true });
  });

  test("shows each member's active work declarations only", async () => {
    const declaration = (id: string, name: string, validityDays: number | null, archived = false) => ({
      id,
      name,
      validityDays,
      archivedAt: archived ? new Date() : null,
    });
    const signature = (id: string, declarationId: string, subject: string, signedOn: string) => ({
      id,
      declarationId,
      subject,
      signedOn,
      createdAt: new Date(`${signedOn}T12:00:00Z`),
    });
    const { dependencies } = teamWorld({
      team: ["org", "volunteer"],
      declarations: [
        declaration("forever", "Безсрочна", null),
        declaration("year", "Годишна", 365),
        declaration("month", "Месечна", 30),
        declaration("old", "Архивирана", null, true),
      ],
      signatures: [
        signature("s1", "forever", "org", "2020-01-01"),
        // Expired long ago, then signed again: the latest counts.
        signature("s2", "year", "org", "2024-01-01"),
        signature("s3", "year", "org", "2026-01-01"),
        // Expires on 2026-11-20: 7 days left.
        signature("s4", "month", "org", "2026-10-22"),
        signature("s5", "old", "org", "2026-11-01"),
        // Expired.
        signature("s6", "month", "volunteer", "2026-09-01"),
      ],
    });
    const team = await listTeamFn({ eventId: EVENT }, dependencies);
    const by = Object.fromEntries(team.map((m) => [m.subject, m]));

    expect(by.org!.workDeclarations).toEqual([
      { declarationId: "forever", name: "Безсрочна", validUntil: null, expiringSoon: false },
      { declarationId: "year", name: "Годишна", validUntil: "2026-12-31", expiringSoon: false },
      { declarationId: "month", name: "Месечна", validUntil: "2026-11-20", expiringSoon: true },
    ]);
    expect(by.volunteer!.workDeclarations).toEqual([]);
  });

  test("an unknown event is a 404", async () => {
    const { dependencies } = teamWorld();
    await expect(listTeamFn({ eventId: "other" }, dependencies)).rejects.toThrow(
      TeamEventNotFoundError,
    );
  });
});

describe("searchTeamCandidatesFn", () => {
  test("leaves out accounts registered for the event and marks members", async () => {
    const { dependencies } = teamWorld({
      team: ["org"],
      registrations: [
        { logtoSubject: "volunteer", status: "waitlisted" },
        { logtoSubject: "juror", status: "cancelled_by_admin" },
      ],
    });
    const found = await searchTeamCandidatesFn(
      { eventId: EVENT, query: "Име" },
      dependencies,
    );
    expect(found.map((c) => [c.subject, c.inTeam])).toEqual([
      ["escort", false],
      ["juror", false],
      ["org", true],
    ]);
  });
});

describe("addTeamMembersFn", () => {
  test("adds new members once and keeps existing ones", async () => {
    const { dependencies, members } = teamWorld({ team: ["org"] });
    await addTeamMembersFn(
      { eventId: EVENT, subjects: ["org", "volunteer", "volunteer"], actor: "org" },
      dependencies,
    );
    expect(members().map((m) => m.memberSubject)).toEqual(["org", "volunteer"]);
  });

  test("an account Logto does not know is refused", async () => {
    const { dependencies, members } = teamWorld();
    await expect(
      addTeamMembersFn(
        { eventId: EVENT, subjects: ["ghost"], actor: "org" },
        dependencies,
      ),
    ).rejects.toThrow(TeamAccountNotFoundError);
    expect(members()).toEqual([]);
  });
});

describe("removeTeamMemberFn", () => {
  test("removes a member with no assignments", async () => {
    const { dependencies, members } = teamWorld({
      team: ["org", "volunteer"],
      owners: [{ entryId: "e1", ownerSubject: "volunteer" }],
      withdrawn: ["e1"],
    });
    await removeTeamMemberFn({ eventId: EVENT, subject: "volunteer" }, dependencies);
    expect(members().map((m) => m.memberSubject)).toEqual(["org"]);
  });

  test("refuses an Owner or an escort, saying where they are assigned", async () => {
    const { dependencies } = teamWorld({
      team: ["org"],
      owners: [{ entryId: "e1", ownerSubject: "org" }],
      escorts: ["org"],
    });
    const error = await removeTeamMemberFn(
      { eventId: EVENT, subject: "org" },
      dependencies,
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TeamMemberInUseError);
    expect((error as TeamMemberInUseError).status).toBe(409);
    expect((error as Error).message).toBe(
      "Членът не може да бъде махнат от екипа: отговорник в 1 запис от програмата; придружител в автобус „А1“",
    );
  });
});

describe("findEscortRole", () => {
  test("is the role whose only permission is logistics:boarding", () => {
    expect(findEscortRole(ROLES)?.id).toBe("r-escort");
    expect(
      findEscortRole([{ ...ROLES[2]!, permissions: ["logistics:boarding", "logistics:admin"] }]),
    ).toBeNull();
  });
});

describe("canGrantPermission", () => {
  const organizer = ["events:admin", "system:admin", "scoring:admin", "logistics:admin"];
  test("covers what one holds and the functions of the modules one administers", () => {
    expect(canGrantPermission(organizer, "events:admin")).toBe(true);
    expect(canGrantPermission(organizer, "scoring:jury")).toBe(true);
    expect(canGrantPermission(organizer, "logistics:boarding")).toBe(true);
    expect(canGrantPermission(organizer, "accommodation:rooms")).toBe(false);
  });

  test("events:delete and service permissions only their holders pass on", () => {
    expect(canGrantPermission(organizer, "events:delete")).toBe(false);
    expect(canGrantPermission([...organizer, "events:delete"], "events:delete")).toBe(true);
    expect(canGrantPermission(organizer, "service:read-scores")).toBe(false);
  });
});

describe("team member roles", () => {
  const SCOPES = ["events:admin", "schedule:admin", "scoring:admin"];

  function rolesWorld(team: string[]) {
    const { dependencies } = teamWorld({ team });
    const roles = ROLES.map((role) => ({ ...role, subjects: [...role.subjects] }));
    const calls: string[] = [];
    const participantDirectory = {
      ...dependencies.participantDirectory,
      listRoles: async () => roles,
      assignRole: async (subject: string, roleId: string) => {
        calls.push(`+${roleId}`);
        roles.find((role) => role.id === roleId)!.subjects.push(subject);
      },
      removeRole: async (subject: string, roleId: string) => {
        calls.push(`-${roleId}`);
        const role = roles.find((r) => r.id === roleId)!;
        role.subjects = role.subjects.filter((s) => s !== subject);
      },
    };
    return { dependencies: { ...dependencies, participantDirectory }, calls };
  }

  test("lists our roles by name, marking the ones the caller may give", async () => {
    const { dependencies } = rolesWorld([]);
    const roles = await listTeamRolesFn({ eventId: EVENT, scopes: SCOPES }, dependencies);
    expect(roles.map((role) => [role.name, role.grantable])).toEqual([
      ["Жури", true],
      ["Организатор", true],
      ["Придружител автобус", false],
    ]);
  });

  const ref = (id: string) => ({ id, name: ROLES.find((r) => r.id === id)!.name });
  const change = (
    dependencies: Parameters<typeof changeTeamMemberRolesFn>[1],
    subject: string,
    add: string[],
    remove: string[],
    actor = "org",
  ) =>
    changeTeamMemberRolesFn(
      { eventId: EVENT, subject, add: add.map(ref), remove: remove.map(ref), actor, scopes: SCOPES },
      dependencies,
    );

  test("gives the roles to add and takes those to remove", async () => {
    const { dependencies, calls } = rolesWorld(["juror"]);
    await change(dependencies, "juror", ["r-org"], ["r-jury"]);
    expect(calls).toEqual(["+r-org", "-r-jury"]);
  });

  test("skips a role already given or not held", async () => {
    const { dependencies, calls } = rolesWorld(["juror"]);
    await change(dependencies, "juror", ["r-jury"], ["r-org"]);
    expect(calls).toEqual([]);
  });

  test("refuses a change to a role the caller may not give, changing nothing", async () => {
    const { dependencies, calls } = rolesWorld(["juror"]);
    await expect(change(dependencies, "juror", ["r-org", "r-escort"], [])).rejects.toThrow(
      RoleNotGrantableError,
    );
    expect(calls).toEqual([]);
  });

  test("refuses someone off the team, one's own account and a role that is not ours", async () => {
    const { dependencies } = rolesWorld(["juror", "org"]);
    await expect(change(dependencies, "volunteer", [], [])).rejects.toThrow(
      TeamMemberNotFoundError,
    );
    await expect(change(dependencies, "org", [], ["r-org"])).rejects.toThrow(OwnRolesError);
    await expect(
      changeTeamMemberRolesFn(
        {
          eventId: EVENT,
          subject: "juror",
          add: [{ id: "r-jury", name: "Друго име" }],
          remove: [],
          actor: "org",
          scopes: SCOPES,
        },
        dependencies,
      ),
    ).rejects.toThrow(RoleNotFoundError);
  });
});
