import { describe, expect, test } from "bun:test";
import {
  changeRolesFn,
  listRoleHoldersFn,
  searchRoleAccountsFn,
} from "../../src/app/shared/roleFns";
import { roleChangeBodySchema, type DirectoryRole } from "../../src/core";

const profile = (id: string, name: string | null) =>
  ({ id, name, email: `${id}@x.test`, phone: null, username: null }) as never;

function world() {
  const roles: DirectoryRole[] = [
    { id: "r-org", name: "Организатор", permissions: ["events:admin"], subjects: ["bob"] },
    { id: "r-del", name: "Организатор (изтриване)", permissions: ["events:delete"], subjects: [] },
    { id: "r-jury", name: "Жури", permissions: ["scoring:jury"], subjects: ["ana", "bob"] },
  ];
  const calls: string[] = [];
  const names: Record<string, string> = { ana: "Ана", bob: "Боби" };
  const participantDirectory = {
    listRoles: async () => roles,
    ensureAllIds: async () => {},
    findById: async (id: string) => (names[id] ? profile(id, names[id]) : null),
    searchAccounts: async () => [profile("bob", "Боби"), profile("cvet", "Цвети")],
    assignRole: async (subject: string, roleId: string) => {
      calls.push(`+${roleId}`);
      roles.find((role) => role.id === roleId)!.subjects.push(subject);
    },
    removeRole: async (_subject: string, roleId: string) => {
      calls.push(`-${roleId}`);
    },
  };
  return { dependencies: { participantDirectory }, calls };
}

describe("listRoleHoldersFn", () => {
  test("lists everyone holding a role of ours once, by name, with their roles", async () => {
    const { dependencies } = world();
    const accounts = await listRoleHoldersFn(dependencies);
    expect(accounts.map((a) => [a.name, a.roles.map((r) => r.name)])).toEqual([
      ["Ана", ["Жури"]],
      ["Боби", ["Организатор", "Жури"]],
    ]);
  });
});

describe("searchRoleAccountsFn", () => {
  test("finds any accounts, those without a role too", async () => {
    const { dependencies } = world();
    const accounts = await searchRoleAccountsFn({ query: "бо" }, dependencies);
    expect(accounts.map((a) => [a.subject, a.roles.length])).toEqual([
      ["bob", 2],
      ["cvet", 0],
    ]);
  });
});

describe("changeRolesFn", () => {
  test("may give any role the caller allows, events:delete included", async () => {
    const { dependencies, calls } = world();
    await changeRolesFn(
      {
        subject: "ana",
        actor: "bob",
        add: [{ id: "r-del", name: "Организатор (изтриване)" }],
        remove: [{ id: "r-jury", name: "Жури" }],
        mayChange: () => true,
      },
      dependencies,
    );
    expect(calls).toEqual(["+r-del", "-r-jury"]);
  });

  test("a role may not be given and taken at once", () => {
    const role = { id: "r-jury", name: "Жури" };
    expect(roleChangeBodySchema.safeParse({ add: [role], remove: [role] }).success).toBe(false);
  });
});
