import { describe, expect, test } from "bun:test";
import { importJurorsFn, previewJurorImportFn } from "../../src/app/scoring/jurorImportFns";
import { JurorRoleNotFoundError } from "../../src/app/scoring/listJudgesFn";
import type { DirectoryRole, ParticipantProfile } from "../../src/core";

const JURY: DirectoryRole = {
  id: "r-jury",
  name: "Жури",
  permissions: ["scoring:jury"],
  subjects: ["maria"],
};

const profile = (id: string, extra: Partial<ParticipantProfile> = {}) =>
  ({ id, name: `Име ${id}`, email: null, phone: null, ...extra }) as ParticipantProfile;

/** Accounts by e-mail and phone, as Logto would find them. */
function fakeDirectory(accounts: ParticipantProfile[], roles: DirectoryRole[] = [JURY]) {
  const created: unknown[] = [];
  const assigned: [string, string][] = [];
  let next = 0;
  return {
    created,
    assigned,
    loggerService: { error: () => {} },
    participantDirectory: {
      listRoles: async () => roles,
      findByIdentifiers: async (query: { email?: string; phone?: string }) =>
        accounts.filter(
          (a) =>
            (query.email && a.email === query.email) || (query.phone && a.phone === query.phone),
        ),
      findById: async (id: string) => accounts.find((a) => a.id === id) ?? null,
      createSignInAccount: async (input: {
        email: string;
        phone: string;
        givenName: string;
        familyName: string;
      }) => {
        if (input.email === "broken@example.com") throw new Error("Logto down");
        created.push(input);
        return profile(`new-${++next}`, {
          name: `${input.givenName} ${input.familyName}`,
          email: input.email,
          phone: input.phone,
        });
      },
      assignRole: async (subject: string, roleId: string) => {
        assigned.push([subject, roleId]);
      },
    },
  };
}

const maria = profile("maria", { email: "maria@example.com", phone: "359888111111" });
const ivan = profile("ivan", { email: "ivan@example.com", phone: "359888222222" });

describe("previewing a juror CSV", () => {
  test("says for each row what it would do", async () => {
    const world = fakeDirectory([maria, ivan]);
    const rows = await previewJurorImportFn(
      {
        rows: [
          { givenName: "Ана", familyName: "Петрова", email: "ANA@example.com", phone: "0888 333 333" },
          { email: "maria@example.com" },
          { phone: "0888222222" },
          { givenName: "Без", email: "nobody@example.com" },
          { email: "not-an-email" },
          { phone: "abc" },
          {},
          { email: "maria@example.com", phone: "0888222222" },
          { phone: "+359 888 111 111" },
          { givenName: "Ана", familyName: "Друга", email: "ana@example.com", phone: "0888444444" },
        ],
      },
      world,
    );
    expect(rows).toEqual([
      {
        status: "new",
        account: { givenName: "Ана", familyName: "Петрова", email: "ana@example.com", phone: "359888333333" },
      },
      {
        status: "existing",
        account: { subject: "maria", name: "Име maria", email: "maria@example.com", phone: "359888111111" },
        isJuror: true,
      },
      {
        status: "existing",
        account: { subject: "ivan", name: "Име ivan", email: "ivan@example.com", phone: "359888222222" },
        isJuror: false,
      },
      { status: "error", message: "Няма профил с тези данни, а за нов липсват: фамилия, телефон" },
      { status: "error", message: "Невалиден имейл" },
      { status: "error", message: "Невалиден телефон" },
      { status: "error", message: "Липсват имейл и телефон" },
      { status: "error", message: "Имейлът и телефонът са на различни профили" },
      // The same account as row 2, found by its phone.
      { status: "error", message: "Повтаря ред 2" },
      { status: "error", message: "Повтаря ред 1" },
    ]);
    expect(world.created).toEqual([]);
    expect(world.assigned).toEqual([]);
  });

  test("is refused when there is no juror's role", async () => {
    const world = fakeDirectory([], []);
    await expect(
      previewJurorImportFn({ rows: [{ email: "maria@example.com" }] }, world),
    ).rejects.toThrow(JurorRoleNotFoundError);
  });
});

describe("adding jurors from a CSV", () => {
  test("makes the new accounts and gives every account the juror's role", async () => {
    const world = fakeDirectory([maria, ivan]);
    const result = await importJurorsFn(
      {
        create: [
          { givenName: "Ана", familyName: "Петрова", email: "ana@example.com", phone: "359888333333" },
        ],
        existing: ["maria", "ivan"],
      },
      world,
    );
    expect(result.created).toHaveLength(1);
    expect(result.created[0]).toMatchObject({ subject: "new-1", name: "Ана Петрова", email: "ana@example.com" });
    expect(result.created[0]!.password).toHaveLength(12);
    expect(result.existing.map((a) => a.subject).sort()).toEqual(["ivan", "maria"]);
    expect(result.failed).toEqual([]);
    // Maria already is a juror.
    expect(world.assigned.sort()).toEqual([
      ["ivan", "r-jury"],
      ["new-1", "r-jury"],
    ]);
  });

  test("a row that fails is reported and the others go on", async () => {
    const world = fakeDirectory([maria]);
    const result = await importJurorsFn(
      {
        create: [
          { givenName: "Счупен", familyName: "Ред", email: "broken@example.com", phone: "359888999999" },
          { givenName: "Заета", familyName: "Поща", email: "maria@example.com", phone: "359888555555" },
          { givenName: "Ана", familyName: "Петрова", email: "ana@example.com", phone: "359888333333" },
        ],
        existing: ["gone"],
      },
      world,
    );
    expect(result.created.map((c) => c.name)).toEqual(["Ана Петрова"]);
    expect(result.failed).toEqual([
      { who: "Счупен Ред", message: "Неочаквана грешка" },
      { who: "Заета Поща", message: "Вече има профил с този имейл или телефон" },
      { who: "gone", message: "Профилът вече не съществува" },
    ]);
  });

  test("an account made without its role keeps its password", async () => {
    const world = fakeDirectory([]);
    world.participantDirectory.assignRole = async () => {
      throw new Error("Logto down");
    };
    const result = await importJurorsFn(
      {
        create: [
          { givenName: "Ана", familyName: "Петрова", email: "ana@example.com", phone: "359888333333" },
        ],
        existing: [],
      },
      world,
    );
    expect(result.created).toHaveLength(1);
    expect(result.failed).toEqual([
      {
        who: "Ана Петрова",
        message: "Профилът е създаден, но ролята „Жури“ не е дадена — внесете го отново с имейла му",
      },
    ]);
  });

  test("without a juror's role nothing is made", async () => {
    const world = fakeDirectory([], []);
    await expect(
      importJurorsFn(
        {
          create: [
            { givenName: "Ана", familyName: "Петрова", email: "ana@example.com", phone: "359888333333" },
          ],
          existing: [],
        },
        world,
      ),
    ).rejects.toThrow(JurorRoleNotFoundError);
    expect(world.created).toEqual([]);
  });
});
