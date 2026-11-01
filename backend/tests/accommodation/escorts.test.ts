import { describe, expect, test } from "bun:test";
import {
  assertEscortsPassengerFn,
  EscortNotInTeamError,
  EscortRoleMissingError,
  EscortRoleNotFoundError,
  EscortTakenError,
  NotYourCoachError,
  setBusEscortsFn,
} from "../../src/app/accommodation/escortFns";
import { listParticipantsFn } from "../../src/app/registration/listParticipantsFn";
import type { DirectoryRole, Principal } from "../../src/core";
import { makeAccommodationDeps, registration } from "./fakes";

const EVENT = "event-1";

const bus = (id: string, escortSubjects: string[]) => ({
  id,
  eventId: EVENT,
  name: `Coach ${id}`,
  operator: null,
  capacity: null,
  transportationType: "organized_bus",
  departurePoint: null,
  departsAt: null,
  escortSubjects,
});

function setup() {
  return makeAccommodationDeps({
    buses: [bus("b1", ["escort-1"]), bus("b2", [])],
    registrations: [registration({ id: "r1" }), registration({ id: "r2" })],
    busAssignments: [
      { id: "a1", eventId: EVENT, registrationId: "r1", busId: "b1", source: "manual", pinned: true, runId: null },
      { id: "a2", eventId: EVENT, registrationId: "r2", busId: "b2", source: "manual", pinned: true, runId: null },
    ],
  });
}

const principal = (subject: string, ...scopes: string[]): Principal => ({
  type: "user",
  subject,
  scopes,
});

/** A coach world for setting escorts: the event's team, our roles and the role grants. */
function escortWorld(options: {
  team?: string[];
  escorts?: string[];
  roles?: DirectoryRole[];
} = {}) {
  const buses = [bus("b1", ["escort-1"]), bus("b2", options.escorts ?? [])];
  const roles = options.roles ?? [ESCORT_ROLE];
  const granted: [string, string][] = [];
  const dependencies = {
    busRepository: {
      listByEvent: async () => buses,
      update: async (id: string, patch: { escortSubjects: string[] }) => {
        const row = buses.find((b) => b.id === id)!;
        Object.assign(row, patch);
        return row;
      },
    },
    eventTeamRepository: {
      listByEvent: async () =>
        (options.team ?? ["escort-1", "escort-2"]).map((memberSubject) => ({
          eventId: EVENT,
          memberSubject,
          addedBy: "admin",
          createdAt: new Date(0),
        })),
    },
    participantDirectory: {
      listRoles: async () => roles,
      assignRole: async (subject: string, roleId: string) => {
        granted.push([subject, roleId]);
      },
      findById: async (id: string) => ({ id, name: `Име ${id}` }),
    },
  } as unknown as Parameters<typeof setBusEscortsFn>[1];
  return { dependencies, granted, buses };
}

const ESCORT_ROLE: DirectoryRole = {
  id: "role-escort",
  name: "Придружител автобус",
  permissions: ["logistics:boarding"],
  subjects: ["escort-1", "escort-2"],
};

describe("setBusEscortsFn", () => {
  test("replaces a coach's escorts", async () => {
    const { dependencies } = escortWorld();
    const updated = await setBusEscortsFn(
      { eventId: EVENT, busId: "b2", subjects: ["escort-2", "escort-2"] },
      dependencies,
    );
    expect(updated.escortSubjects).toEqual(["escort-2"]);
  });

  test("an account escorts at most one coach per event", async () => {
    const { dependencies } = escortWorld();
    await expect(
      setBusEscortsFn(
        { eventId: EVENT, busId: "b2", subjects: ["escort-1"] },
        dependencies,
      ),
    ).rejects.toThrow(EscortTakenError);
  });

  test("a new escort must be on the event's team", async () => {
    const { dependencies } = escortWorld({ team: ["escort-1"] });
    await expect(
      setBusEscortsFn(
        { eventId: EVENT, busId: "b2", subjects: ["escort-2"] },
        dependencies,
      ),
    ).rejects.toThrow(EscortNotInTeamError);
  });

  test("an escort the coach already had may stay off the team", async () => {
    const { dependencies } = escortWorld({ team: [], escorts: ["escort-2"] });
    const updated = await setBusEscortsFn(
      { eventId: EVENT, busId: "b2", subjects: ["escort-2"] },
      dependencies,
    );
    expect(updated.escortSubjects).toEqual(["escort-2"]);
  });

  test("an escort without the role is refused with their name until the grant is confirmed", async () => {
    const { dependencies, granted, buses } = escortWorld({
      team: ["admin-1"],
    });
    const error = await setBusEscortsFn(
      { eventId: EVENT, busId: "b2", subjects: ["admin-1"] },
      dependencies,
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EscortRoleMissingError);
    expect((error as Error).message).toContain("Име admin-1");
    expect(granted).toEqual([]);
    expect(buses[1]!.escortSubjects).toEqual([]);
  });

  test("a confirmed grant gives the escort's role, then saves the coach", async () => {
    const { dependencies, granted } = escortWorld({ team: ["admin-1", "escort-2"] });
    const updated = await setBusEscortsFn(
      {
        eventId: EVENT,
        busId: "b2",
        subjects: ["admin-1", "escort-2"],
        grantRole: true,
      },
      dependencies,
    );
    expect(granted).toEqual([["admin-1", "role-escort"]]);
    expect(updated.escortSubjects).toEqual(["admin-1", "escort-2"]);
  });

  test("a failed grant leaves the coach unchanged", async () => {
    const { dependencies, buses } = escortWorld({ team: ["admin-1"] });
    (dependencies.participantDirectory as unknown as { assignRole: () => Promise<void> }).assignRole =
      async () => {
        throw new Error("Logto down");
      };
    await expect(
      setBusEscortsFn(
        { eventId: EVENT, busId: "b2", subjects: ["admin-1"], grantRole: true },
        dependencies,
      ),
    ).rejects.toThrow("Logto down");
    expect(buses[1]!.escortSubjects).toEqual([]);
  });

  test("without an escort role in Logto the grant is refused", async () => {
    const { dependencies } = escortWorld({ team: ["admin-1"], roles: [] });
    await expect(
      setBusEscortsFn(
        { eventId: EVENT, busId: "b2", subjects: ["admin-1"], grantRole: true },
        dependencies,
      ),
    ).rejects.toThrow(EscortRoleNotFoundError);
  });
});

describe("assertEscortsPassengerFn", () => {
  const check = (registrationId: string, who: Principal) =>
    assertEscortsPassengerFn(
      { eventId: EVENT, registrationId, principal: who },
      setup().dependencies,
    );

  test("an escort acts on their own coach's passengers", async () => {
    await expect(check("r1", principal("escort-1", "logistics:boarding"))).resolves.toBeUndefined();
  });

  test("an escort is refused for another coach's passenger", async () => {
    await expect(check("r2", principal("escort-1", "logistics:boarding"))).rejects.toThrow(NotYourCoachError);
  });

  test("an escort without a coach is refused", async () => {
    await expect(check("r1", principal("escort-9", "logistics:boarding"))).rejects.toThrow(NotYourCoachError);
  });

  test("the logistics admin acts on every coach", async () => {
    await expect(check("r2", principal("admin", "logistics:admin"))).resolves.toBeUndefined();
  });
});

describe("participant list for an escort", () => {
  const list = (subject: string, ...scopes: string[]) =>
    listParticipantsFn(
      { eventId: EVENT, scopes, subject, includeCancelled: false },
      setup().dependencies,
    );

  test("an escort sees only their coach's passengers", async () => {
    const { participants } = await list("escort-1", "logistics:boarding");
    expect(participants.map((row) => row.id)).toEqual(["r1"]);
  });

  test("an escort without a coach sees nobody", async () => {
    const { participants } = await list("escort-9", "logistics:boarding");
    expect(participants).toEqual([]);
  });

  test("the logistics admin sees everyone", async () => {
    const { participants } = await list("admin", "logistics:admin");
    expect(participants.map((row) => row.id)).toEqual(["r1", "r2"]);
  });
});
