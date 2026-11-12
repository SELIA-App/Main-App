import { describe, expect, test } from "bun:test";
import { createProtocolDataSource } from "../../src/app/export/protocols/loadProtocolData";
import { EVENT_ID, makeWorld, type WorldOptions } from "./protocol-world";

const load = (opts: WorldOptions, subcategoryId: string | null = null, categoryId = "cat") =>
  createProtocolDataSource(EVENT_ID, makeWorld(opts)).load({ categoryId, subcategoryId });

const crit = (id: string, extra: object = {}) => ({ id, name: id, ...extra });
const people = [
  { id: "r1", given: "Иван", middle: "Петров", family: "Иванов", categoryId: "cat" },
  { id: "r2", given: "Мария", middle: "Георгиева", family: "Петрова", categoryId: "cat" },
  { id: "r3", given: "Георги", family: "Тодоров", categoryId: "cat" },
];

describe("protocol data", () => {
  test("ranks with 1, 1, 3, names, school and ordered criteria", async () => {
    const data = await load({
      registrations: [
        { ...people[0], schoolId: "s1", settlement: "Варна", grade: 9 },
        people[1],
        people[2],
      ],
      schools: { s1: { fullName: "Първа гимназия", shortName: "ПГ", settlement: "София" } },
      criteria: [
        crit("b", { phaseId: "p2", position: 0 }),
        crit("a", { phaseId: "p1", position: 5 }),
        crit("auto", { isAutomatic: true }),
        crit("c", { phaseId: "p1", position: 1 }),
      ],
      phases: [{ id: "p1", order: 1 }, { id: "p2", order: 2 }],
      scores: [
        ...["a", "b", "c"].flatMap((c) => [
          { r: "r1", c, juror: "j1", value: 8 },
          { r: "r2", c, juror: "j1", value: 8 },
          { r: "r3", c, juror: "j1", value: 5 },
        ]),
      ],
    });
    expect(data.criteria.map((c) => c.id)).toEqual(["c", "a", "b"]);
    expect(data.ranked.map((r) => [r.participant.registrationId, r.place])).toEqual([
      ["r1", 1],
      ["r2", 1],
      ["r3", 3],
    ]);
    const first = data.ranked[0]!;
    expect(first.participant.fullName).toBe("Иван Петров Иванов");
    expect(first.participant.abbreviatedName).toBe("Иван П. Иванов");
    expect(first.participant.schoolShortName).toBe("ПГ");
    expect(first.participant.schoolSettlement).toBe("София");
    expect(first.participant.participantSettlement).toBe("Варна");
    expect(first.participant.grade).toBe(9);
    expect(first.total).toBe(24);
  });

  test("short school name falls back to the full name; points are rounded to two decimals", async () => {
    const data = await load({
      registrations: [{ ...people[0], schoolId: "s1" }],
      schools: { s1: { fullName: "Втора гимназия", settlement: "Русе" } },
      criteria: [crit("a")],
      maxExaminers: 2,
      scores: [
        { r: "r1", c: "a", juror: "j1", value: 7 },
        { r: "r1", c: "a", juror: "j2", value: 8 },
        { r: "r1", c: "a", juror: "j3", value: 8 },
      ],
    });
    expect(data.ranked[0]!.participant.schoolShortName).toBe("Втора гимназия");
    expect(data.ranked[0]!.criteria.a).toBe(7.67);
    expect(data.ranked[0]!.total).toBe(7.67);
  });

  test("pending, absent (not turned in, not coming, withdrawn excluded)", async () => {
    const data = await load({
      registrations: [
        people[0]!,
        { ...people[1]!, id: "r2" },
        { id: "r4", given: "Анна", family: "Не", categoryId: "cat", turnedIn: false },
        { id: "r5", given: "Борис", family: "Няма", categoryId: "cat", turnedIn: true },
        { id: "r6", given: "Васил", family: "Отказал", categoryId: "cat", turnedIn: false, status: "cancelled_by_admin" },
        { id: "r7", given: "Гена", family: "Друга", categoryId: "other", turnedIn: false },
      ],
      maxExaminers: 2,
      criteria: [crit("a")],
      scores: [
        { r: "r1", c: "a", juror: "j1", value: 8 },
        { r: "r1", c: "a", juror: "j2", value: 8 },
        { r: "r2", c: "a", juror: "j1", value: 6 },
      ],
      notComing: ["r5"],
    });
    expect(data.ranked.map((r) => r.participant.registrationId)).toEqual(["r1"]);
    expect(data.pending.map((r) => [r.participant.registrationId, r.place, r.total])).toEqual([["r2", null, 6]]);
    expect(data.pending[0]!.pendingReason).toEqual({ kind: "jury", finished: 1, needed: 2 });
    expect(data.ranked[0]!.pendingReason).toBeNull();
    expect(data.absent.map((a) => a.registrationId).sort()).toEqual(["r4", "r5"]);
  });

  test("a pending row says why: no automatic points yet, or a group member not coming", async () => {
    const automatic = await load({
      registrations: [people[0]!],
      criteria: [crit("auto", { isAutomatic: true })],
      scores: [],
    });
    expect(automatic.pending[0]!.pendingReason).toEqual({ kind: "automatic" });

    const group = await load({
      categories: [{ id: "cat", name: "Отбори", isGroup: true }],
      registrations: [
        { ...people[0]!, groupId: "g1" },
        { ...people[1]!, groupId: "g1" },
      ],
      groups: [{ id: "g1", categoryId: "cat", name: "Алфа" }],
      criteria: [crit("a")],
      maxExaminers: 1,
      scores: [
        { r: "r1", c: "a", juror: "j1", value: 8 },
        { r: "r2", c: "a", juror: "j1", value: 8 },
      ],
      notComing: ["r2"],
    });
    expect(group.pending.map((r) => [r.participant.registrationId, r.pendingReason])).toEqual([
      ["r1", { kind: "group_not_coming" }],
    ]);
  });

  test("results: ranked and pending together by total, the placed first on a tie", async () => {
    const data = await load({
      registrations: [
        people[0]!,
        { ...people[1]!, id: "r2" },
        { id: "r3", given: "Петър", family: "Трети", categoryId: "cat" },
      ],
      maxExaminers: 2,
      criteria: [crit("a")],
      scores: [
        { r: "r1", c: "a", juror: "j1", value: 5 },
        { r: "r1", c: "a", juror: "j2", value: 5 },
        // Pending (one juror), above r1 and level with r3.
        { r: "r2", c: "a", juror: "j1", value: 9 },
        { r: "r3", c: "a", juror: "j1", value: 9 },
        { r: "r3", c: "a", juror: "j2", value: 9 },
      ],
    });
    expect(data.results.map((r) => [r.participant.registrationId, r.place, r.total])).toEqual([
      ["r3", 1, 9],
      ["r2", null, 9],
      ["r1", 2, 5],
    ]);
  });

  test("jurors: alphabetical, only finished participants, own places, drafts counted", async () => {
    const data = await load({
      registrations: people,
      criteria: [crit("a"), crit("b")],
      maxExaminers: 1,
      jurors: { jz: { name: "Яна Юрукова" }, ja: { username: "angel" }, jb: { name: "Борис Бояджиев" } },
      scores: [
        { r: "r1", c: "a", juror: "jz", value: 9 },
        { r: "r1", c: "b", juror: "jz", value: 9 },
        { r: "r2", c: "a", juror: "jz", value: 9 },
        { r: "r2", c: "b", juror: "jz", value: 9 },
        { r: "r3", c: "a", juror: "jz", value: 1 },
        { r: "r3", c: "b", juror: "jz", value: 1, finished: false },
        { r: "r1", c: "a", juror: "ja", value: 3 },
        { r: "r1", c: "b", juror: "ja", value: 3 },
        { r: "r2", c: "a", juror: "ja", value: 5 },
        { r: "r2", c: "b", juror: "ja", value: 5 },
      ],
    });
    // „Борис…“, „Яна…“ by profile name, „angel“ by username: bg collation puts latin after cyrillic or before; just check set order is by name.
    const names = data.jurors.map((j) => j.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "bg")));
    const yana = data.jurors.find((j) => j.subject === "jz")!;
    expect(yana.rows.map((r) => [r.participant.registrationId, r.place, r.result])).toEqual([
      ["r1", 1, 18],
      ["r2", 1, 18],
    ]);
    const angel = data.jurors.find((j) => j.subject === "ja")!;
    expect(angel.name).toBe("angel");
    expect(angel.rows.map((r) => [r.participant.registrationId, r.place])).toEqual([
      ["r2", 1],
      ["r1", 2],
    ]);
    expect(data.jurors.find((j) => j.subject === "jb")).toBeUndefined();
    expect(data.unfinishedDraftCount).toBe(1);
  });

  test("every juror assigned to the category or the age group is listed, assignments to other age groups or categories are not", async () => {
    const opts = {
      registrations: [{ ...people[0], subcategoryId: "s1" }, people[1], people[2]],
      criteria: [crit("a")],
      subcategories: [
        { id: "s1", categoryId: "cat", name: "Малки" },
        { id: "s2", categoryId: "cat", name: "Големи" },
      ],
      jurors: {
        j1: { name: "Анна" },
        j2: { name: "Борис" },
        j3: { name: "Васил" },
        j4: { name: "Галя" },
        j5: { name: "Дора" },
      },
      assignments: [
        { juror: "j1" },
        { juror: "j2", subcategoryId: "s1", phaseId: "p9" },
        { juror: "j3", subcategoryId: "s2" },
        { juror: "j4", categoryId: "other" },
      ],
      scores: [{ r: "r1", c: "a", juror: "j5", value: 7 }],
    } satisfies WorldOptions;
    const small = await load(opts, "s1");
    expect(small.jurors.map((j) => j.subject)).toEqual(["j1", "j2", "j5"]);
    expect(small.jurors.find((j) => j.subject === "j1")!.rows).toEqual([]);
    const whole = await load(opts);
    expect(whole.jurors.map((j) => j.subject)).toEqual(["j1", "j5"]);
  });

  test("group category: every member on a row with the group's place; juror places count groups", async () => {
    const data = await load({
      categories: [{ id: "cat", name: "Отбори", isGroup: true }],
      registrations: [
        { id: "m1", given: "Ана", family: "А", categoryId: "cat", groupId: "g1" },
        { id: "m2", given: "Бора", family: "Б", categoryId: "cat", groupId: "g1" },
        { id: "m3", given: "Вера", family: "В", categoryId: "cat", groupId: "g2" },
      ],
      groups: [
        { id: "g1", categoryId: "cat", name: "Алфа" },
        { id: "g2", categoryId: "cat", name: "Бета" },
      ],
      criteria: [crit("a")],
      jurors: { j1: { name: "Жури Едно" } },
      scores: ["m1", "m2", "m3"].map((r, i) => ({ r, c: "a", juror: "j1", value: i < 2 ? 9 : 4 })),
    });
    expect(data.ranked.map((r) => [r.participant.registrationId, r.participant.groupName, r.place])).toEqual([
      ["m1", "Алфа", 1],
      ["m2", "Алфа", 1],
      ["m3", "Бета", 2],
    ]);
    expect(data.jurors[0]!.rows.map((r) => r.place)).toEqual([1, 1, 2]);
  });

  test("a Top-N phase without a current phase is flagged", async () => {
    const data = await load({
      registrations: [people[0]!],
      criteria: [crit("a")],
      phases: [{ id: "p1", order: 1, topNOnly: true }],
      currentPhaseId: null,
      topN: 3,
      scores: [],
    });
    expect(data.topNWithoutCurrentPhase).toBe(true);
  });
});
