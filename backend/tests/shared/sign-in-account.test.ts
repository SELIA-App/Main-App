import { describe, expect, test } from "bun:test";
import {
  AccountExistsError,
  createSignInAccountFn,
  generatePassword,
} from "../../src/app/shared/signInAccountFns";
import { createTeamAccountFn } from "../../src/app/team/teamFns";
import {
  createJurorAccountFn,
  JurorRoleNotFoundError,
} from "../../src/app/scoring/listJudgesFn";
import type { DirectoryRole, ParticipantProfile } from "../../src/core";

const INPUT = {
  givenName: "Ана",
  familyName: "Петрова",
  email: "ana@example.com",
  phone: "0888123456",
};

const profile = (id: string, extra: Partial<ParticipantProfile> = {}) =>
  ({ id, name: `Име ${id}`, email: null, phone: null, ...extra }) as ParticipantProfile;

function fakeDirectory(taken: ParticipantProfile[] = [], roles: DirectoryRole[] = []) {
  const created: unknown[] = [];
  const assigned: [string, string][] = [];
  return {
    created,
    assigned,
    participantDirectory: {
      findByIdentifiers: async () => taken,
      createSignInAccount: async (input: { email: string; phone: string; givenName: string; familyName: string; password: string }) => {
        created.push(input);
        return profile("new-1", {
          name: `${input.givenName} ${input.familyName}`,
          email: input.email,
          phone: input.phone,
        });
      },
      listRoles: async () => roles,
      assignRole: async (subject: string, roleId: string) => {
        assigned.push([subject, roleId]);
      },
    },
  };
}

describe("generated passwords", () => {
  test("12 characters, one of each kind, `_` the only symbol, no look-alikes", () => {
    for (let i = 0; i < 200; i++) {
      const password = generatePassword();
      expect(password).toHaveLength(12);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/\d/);
      expect(password).toContain("_");
      expect(password).toMatch(/^[A-Za-z0-9_]+$/);
      expect(password).not.toMatch(/[0O1lIiojBSsZz258]/);
    }
  });
});

describe("making a sign-in account", () => {
  test("creates it with a generated password and hands the credentials back", async () => {
    const world = fakeDirectory();
    const credentials = await createSignInAccountFn(INPUT, world);
    expect(credentials).toMatchObject({
      subject: "new-1",
      name: "Ана Петрова",
      email: "ana@example.com",
      phone: "359888123456",
    });
    expect(credentials.password).toHaveLength(12);
    expect(world.created).toEqual([
      { ...INPUT, phone: "359888123456", password: credentials.password },
    ]);
  });

  test("a taken e-mail or phone is refused with the accounts that hold them", async () => {
    const world = fakeDirectory([
      profile("a", { email: "ana@example.com" }),
      profile("b", { phone: "359888123456" }),
    ]);
    const error = await createSignInAccountFn(INPUT, world).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AccountExistsError);
    expect((error as AccountExistsError).status).toBe(409);
    expect((error as AccountExistsError).message).toBe(
      "Имейлът и телефонът са на различни профили",
    );
    expect((error as AccountExistsError).issues.accounts).toEqual([
      { subject: "a", name: "Име a", email: "ana@example.com", phone: null },
      { subject: "b", name: "Име b", email: null, phone: "359888123456" },
    ]);
    expect(world.created).toEqual([]);
  });
});

describe("a new Team member's account", () => {
  test("goes on the event's team", async () => {
    const world = fakeDirectory();
    const added: unknown[] = [];
    await createTeamAccountFn(
      { eventId: "event-1", input: INPUT, actor: "org" },
      {
        ...world,
        eventRepository: { get: async () => ({ id: "event-1" }) as never },
        eventTeamRepository: {
          listByEvent: async () => [],
          add: async (...args) => {
            added.push(args);
          },
          remove: async () => {},
        },
      },
    );
    expect(added).toEqual([["event-1", ["new-1"], "org"]]);
  });
});

describe("a new juror's account", () => {
  const jury: DirectoryRole = { id: "r-jury", name: "Жури", permissions: ["scoring:jury"], subjects: [] };

  test("gets the juror's role", async () => {
    const world = fakeDirectory([], [jury]);
    await createJurorAccountFn(INPUT, world);
    expect(world.assigned).toEqual([["new-1", "r-jury"]]);
  });

  test("without a juror's role nothing is created", async () => {
    const world = fakeDirectory([], [{ ...jury, permissions: ["scoring:jury", "scoring:admin"] }]);
    await expect(createJurorAccountFn(INPUT, world)).rejects.toThrow(JurorRoleNotFoundError);
    expect(world.created).toEqual([]);
  });
});
