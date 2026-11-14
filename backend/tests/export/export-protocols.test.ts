import { describe, expect, test } from "bun:test";
import ExcelJS from "exceljs";
import {
  ProtocolTemplateError,
  exportProtocolsFn,
  protocolsFilename,
  type ProtocolSelection,
} from "../../src/app/export/protocols/exportProtocolsFn";
import { EVENT_ID, makeWorld, type WorldOptions } from "./protocol-world";
import { buildTemplate } from "./protocol-template";

const NOW = new Date("2026-11-11T19:54:00Z");

const person = (id: string, given: string, family: string, extra: object = {}) => ({
  id,
  given,
  family,
  categoryId: "cat",
  ...extra,
});

const world = (extra: Partial<WorldOptions> = {}): WorldOptions => ({
  registrations: [
    person("r1", "Иван", "Иванов"),
    person("r2", "Мария", "Петрова"),
    person("r3", "Георги", "Тодоров"),
    person("r4", "Анна", "Чакаща"),
    person("r5", "Борис", "Неявил", { turnedIn: false }),
  ],
  criteria: [
    { id: "c1", name: "Идея", maxPoints: 10, position: 0 },
    { id: "c2", name: "Код", maxPoints: 5, position: 1 },
  ],
  maxExaminers: 2,
  jurors: { ja: { name: "Борис Бояджиев" }, jb: { name: "Анна Андонова" } },
  scores: [
    ...(["ja", "jb"] as const).flatMap((juror) => [
      { r: "r1", c: "c1", juror, value: 8 },
      { r: "r1", c: "c2", juror, value: 4 },
      { r: "r2", c: "c1", juror, value: 8 },
      { r: "r2", c: "c2", juror, value: 4 },
      { r: "r3", c: "c1", juror, value: 5 },
      { r: "r3", c: "c2", juror, value: 2 },
    ]),
    { r: "r4", c: "c1", juror: "ja", value: 9 },
    { r: "r4", c: "c2", juror: "ja", value: 5 },
  ],
  ...extra,
});

const both: ProtocolSelection = { categoryId: "cat", subcategoryId: null, public: true, internal: true };

async function run(
  opts: WorldOptions,
  template: Uint8Array,
  scopes: ProtocolSelection[] = [both],
  absentText = "не се явил",
) {
  const deps = { ...makeWorld(opts), clock: { now: () => NOW } };
  const result = await exportProtocolsFn(
    { eventId: EVENT_ID, template, absentText, scopes },
    deps as never,
  );
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(result.buffer) as never);
  return { wb, result };
}

const merges = (ws: ExcelJS.Worksheet) => (ws.model as unknown as { merges: string[] }).merges;
const col = (ws: ExcelJS.Worksheet, c: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ws.getCell(`${c}${from + i}`).value);

describe("protocol export", () => {
  test("names the file with the Sofia time", () => {
    expect(protocolsFilename("test-2026", NOW)).toBe("protocols_test-2026_2026-11-11_21-54.xlsx");
    // Summer time (UTC+3) and a date that changes in Sofia.
    expect(protocolsFilename("test-2026", new Date("2026-07-01T22:30:00Z"))).toBe(
      "protocols_test-2026_2026-07-02_01-30.xlsx",
    );
    expect(protocolsFilename("test-2026", NOW, "public")).toBe(
      "protocols_test-2026_2026-11-11_21-54_public.xlsx",
    );
    expect(protocolsFilename("test-2026", NOW, "internal")).toBe(
      "protocols_test-2026_2026-11-11_21-54_internal.xlsx",
    );
  });

  test("lists every template problem at once", async () => {
    const template = await buildTemplate({
      skip: ["Жури"],
      tweak: (wb) => {
        wb.getWorksheet("Публичен")!.getCell("H1").value = "{{нещо си}}";
        wb.getWorksheet("Публичен")!.getCell("H2").value = "{{резултат на журито}}";
        wb.getWorksheet("Общ")!.getCell("H1").value = "{{ ТРИ  ИМЕНА }}";
      },
    });
    const error = await run(world(), template).catch((e) => e);
    expect(error).toBeInstanceOf(ProtocolTemplateError);
    expect(error.status).toBe(422);
    const issues = error.issues as string[];
    expect(issues).toHaveLength(4);
    expect(issues.some((i) => i.includes("„Публичен“, клетка H1") && i.includes("непознат маркер „{{нещо си}}“"))).toBe(true);
    expect(issues.some((i) => i.includes("„Публичен“, клетка H2") && i.includes("не се използва в този лист"))).toBe(true);
    expect(issues.some((i) => i.includes("„Общ“, клетка H1") && i.includes("в реда с участниците (ред 4)"))).toBe(true);
    expect(issues).toContain("Липсва лист „Жури“.");
  });

  test("„Жури“ is always required, even when no juror has anything finished", async () => {
    const template = await buildTemplate({ skip: ["Жури"] });
    const error = await run(world({ scores: [], jurors: {} }), template).catch((e) => e);
    expect(error).toBeInstanceOf(ProtocolTemplateError);
    expect(error.issues).toContain("Липсва лист „Жури“.");
  });

  test("the juror's name in the footer of „Общ“ is a template problem", async () => {
    const template = await buildTemplate({
      tweak: (wb) => {
        wb.getWorksheet("Общ")!.headerFooter.oddFooter = "&CЖури: {{име на журито}}";
        wb.getWorksheet("Публичен")!.getCell("H2").value = "{{резултат на журито}}";
      },
    });
    const error = await run(world(), template).catch((e) => e);
    expect(error).toBeInstanceOf(ProtocolTemplateError);
    const issues = error.issues as string[];
    expect(issues).toHaveLength(2);
    expect(
      issues.some(
        (i) =>
          i.includes("„Общ“, колонтитул") &&
          i.includes("{{име на журито}}") &&
          i.includes("много журита") &&
          i.includes("редовете за подпис"),
      ),
    ).toBe(true);
  });

  test("a juror's name on the other sheet names the marker to use", async () => {
    const template = await buildTemplate({
      tweak: (wb) => {
        wb.getWorksheet("Общ")!.getCell("A7").value = "{{име на журито}}";
        wb.getWorksheet("Жури")!.getCell("A7").value = "{{имена на журитата}}";
      },
    });
    const error = await run(world(), template).catch((e) => e);
    expect(error).toBeInstanceOf(ProtocolTemplateError);
    expect(error.issues).toEqual(
      expect.arrayContaining([
        "Лист „Общ“, клетка A7: маркерът „{{име на журито}}“ не се използва в този лист. Използвайте „{{имена на журитата}}“.",
        "Лист „Жури“, клетка A7: маркерът „{{имена на журитата}}“ не се използва в този лист. Използвайте „{{име на журито}}“.",
      ]),
    );
  });

  test("a juror who scored a participant only in another category is not in this one's protocols", async () => {
    const { wb } = await run(
      world({
        categories: [
          { id: "cat", name: "Програмиране" },
          { id: "other", name: "Разказ" },
        ],
        criteria: [
          { id: "c1", name: "Идея", maxPoints: 10, position: 0 },
          { id: "c2", name: "Код", maxPoints: 5, position: 1 },
          { id: "x1", name: "Сюжет", maxPoints: 10, position: 0, categoryId: "other" },
        ],
        jurors: { ja: { name: "Борис Бояджиев" }, jb: { name: "Анна Андонова" }, jx: { name: "Васил Василев" } },
        assignments: [{ juror: "jx", categoryId: "other" }],
        scores: [
          ...world().scores,
          // r1 is also in „Разказ“ (an additional participation), scored there by jx; one draft too.
          { r: "r1", c: "x1", juror: "jx", value: 7 },
          { r: "r2", c: "x1", juror: "jx", value: 3, finished: false },
        ],
      }),
      await buildTemplate(),
    );
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Публичен Програмиране",
      "Общ Програмиране",
      "Жури Андонова Програмиране",
      "Жури Бояджиев Програмиране",
    ]);
    const overall = wb.getWorksheet("Общ Програмиране")!;
    expect(col(overall, "A", 10, 14)).toEqual([
      "Оценил:",
      "Анна Андонова",
      "Оценил:",
      "Борис Бояджиев",
      "Край на протокола",
    ]);
  });

  test("an age group's protocols have only its own jurors and those of the whole category", async () => {
    const { wb } = await run(
      world({
        subcategories: [
          { id: "g79", categoryId: "cat", name: "7-9" },
          { id: "g1012", categoryId: "cat", name: "10-12" },
        ],
        registrations: [
          person("r1", "Иван", "Иванов", { subcategoryId: "g1012" }),
          person("r2", "Мария", "Петрова", { subcategoryId: "g79" }),
        ],
        jurors: { ja: { name: "Борис Бояджиев" }, jb: { name: "Анна Андонова" }, jc: { name: "Васил Василев" } },
        assignments: [
          { juror: "ja", subcategoryId: "g1012" },
          { juror: "jb", subcategoryId: "g79" },
          { juror: "jc", subcategoryId: null },
        ],
        scores: [
          { r: "r1", c: "c1", juror: "ja", value: 8 },
          { r: "r1", c: "c2", juror: "ja", value: 4 },
          { r: "r2", c: "c1", juror: "jb", value: 6 },
          { r: "r2", c: "c2", juror: "jb", value: 3 },
        ],
      }),
      await buildTemplate(),
      [{ categoryId: "cat", subcategoryId: "g1012", public: false, internal: true }],
    );
    expect(wb.worksheets.map((w) => w.name.split(" ").slice(0, 2).join(" "))).toEqual([
      "Общ Програмиране",
      "Жури Бояджиев",
      "Жури Василев",
    ]);
  });

  test("a juror assigned to the category without scores gets an empty sheet and a signature", async () => {
    const { wb } = await run(
      world({
        jurors: { ja: { name: "Борис Бояджиев" }, jb: { name: "Анна Андонова" }, jc: { name: "Васил Василев" } },
        assignments: [{ juror: "jc" }, { juror: "ja" }],
      }),
      await buildTemplate(),
    );
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Публичен Програмиране",
      "Общ Програмиране",
      "Жури Андонова Програмиране",
      "Жури Бояджиев Програмиране",
      "Жури Василев Програмиране",
    ]);
    const overall = wb.getWorksheet("Общ Програмиране")!;
    expect(col(overall, "A", 10, 16)).toEqual([
      "Оценил:",
      "Анна Андонова",
      "Оценил:",
      "Борис Бояджиев",
      "Оценил:",
      "Васил Василев",
      "Край на протокола",
    ]);
    const empty = wb.getWorksheet("Жури Василев Програмиране")!;
    // No participant rows: the table is empty, the signature follows the header.
    expect(col(empty, "A", 4, 6)).toEqual([null, "Оценил:", "Васил Василев"]);
    expect(empty.headerFooter.oddFooter).toBe("&CЖури: Васил Василев");
  });

  test("a file that is not an Excel file is a template problem", async () => {
    const error = await run(world(), new Uint8Array([1, 2, 3])).catch((e) => e);
    expect(error).toBeInstanceOf(ProtocolTemplateError);
  });

  test("„Общ“ may be missing for a public-only export", async () => {
    const template = await buildTemplate({ skip: ["Общ"] });
    const { wb } = await run(world(), template, [{ ...both, internal: false }]);
    expect(wb.worksheets).toHaveLength(1);
  });

  test("sheets grouped per scope: public, overall, jurors alphabetically; names fit Excel", async () => {
    const { wb } = await run(world(), await buildTemplate());
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Публичен Програмиране",
      "Общ Програмиране",
      "Жури Андонова Програмиране",
      "Жури Бояджиев Програмиране",
    ]);
    for (const w of wb.worksheets) expect(w.name.length).toBeLessThanOrEqual(31);
  });

  test("repeats the sample row per participant and shifts what is below", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const ws = wb.getWorksheet("Публичен Програмиране")!;
    // 4 with points (the pending one by its total) + 1 absent = 5 rows from row 4.
    expect(col(ws, "B", 4, 8)).toEqual([
      "Анна Чакаща",
      "Иван Иванов",
      "Мария Петрова",
      "Георги Тодоров",
      "Борис Неявил",
    ]);
    expect(ws.getCell("A9").value).toBeNull();
    // The blank row (5) and the thanks (6) moved down by 4.
    expect(ws.getCell("A10").value).toBe("Благодарим на участниците");
    expect(ws.getRow(5).height).toBe(22);
    expect(ws.getRow(8).height).toBe(22);
    // The header is untouched.
    expect(ws.getCell("A2").value).toBe("Възрастова група: ");
    expect(ws.getRow(1).height).toBe(40);
  });

  test("expands the criterion column and shifts the columns to its right", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const ws = wb.getWorksheet("Публичен Програмиране")!;
    expect(ws.getCell("D3").value).toBe("Идея (макс. 10,00)");
    expect(ws.getCell("E3").value).toBe("Код (макс. 5,00)");
    expect(ws.getCell("F3").value).toBe("Сбор");
    expect(ws.getCell("G3").value).toBe("Друго");
    expect(ws.getCell("D5").value).toBe(8);
    expect(ws.getCell("E5").value).toBe(4);
    expect(ws.getCell("F5").value).toBe(12);
    expect(ws.getCell("G5").value).toBe(12);
    expect(ws.getCell("D5").numFmt).toBe("0.00");
    expect(ws.getCell("A5").numFmt).toBe("0");
    expect(ws.getColumn(4).width).toBe(14);
    expect(ws.getColumn(5).width).toBe(14);
    expect(ws.getColumn(6).width).toBe(12);
    expect(ws.getCell("E3").border?.bottom?.style).toBe("thin");
  });

  test("merges equal places into one cell and keeps the next place skipped", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const ws = wb.getWorksheet("Публичен Програмиране")!;
    expect(merges(ws)).toContain("A5:A6");
    expect(ws.getCell("A5").value).toBe(1);
    expect(ws.getCell("A7").value).toBe(3);
  });

  test("an absent participant has no place and one merged cell with the text", async () => {
    const { wb } = await run(world(), await buildTemplate(), [both], "отсъства");
    const ws = wb.getWorksheet("Публичен Програмиране")!;
    expect(ws.getCell("A8").value).toBeNull();
    expect(ws.getCell("B8").value).toBe("Борис Неявил");
    expect(ws.getCell("D8").value).toBe("отсъства");
    expect(merges(ws)).toContain("D8:G8");
  });

  test("without the absent, „Публичен“ and „Общ“ end with the last result", async () => {
    const deps = { ...makeWorld(world()), clock: { now: () => NOW } };
    const result = await exportProtocolsFn(
      { eventId: EVENT_ID, template: await buildTemplate(), absentText: "", includeAbsent: false, scopes: [both] },
      deps as never,
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(result.buffer) as never);
    for (const name of ["Публичен Програмиране", "Общ Програмиране"]) {
      const ws = wb.getWorksheet(name)!;
      expect(col(ws, "B", 4, 7)).toEqual(["Анна Чакаща", "Иван Иванов", "Мария Петрова", "Георги Тодоров"]);
      expect(ws.getCell("B8").value).toBeNull();
      for (let r = 1; r <= ws.rowCount; r++) {
        for (const c of ["B", "D"]) {
          expect(ws.getCell(`${c}${r}`).value).not.toBe("Борис Неявил");
        }
      }
      expect(merges(ws).some((m) => m.startsWith("D8:"))).toBe(false);
    }
    // „Публичен“: 4 rows from row 4, then the blank row and the thanks moved down by 3.
    expect(wb.getWorksheet("Публичен Програмиране")!.getCell("A9").value).toBe("Благодарим на участниците");
  });

  test("without the absent, a scope with only absent participants gets an empty table", async () => {
    const deps = {
      ...makeWorld(world({ registrations: [person("r5", "Борис", "Неявил", { turnedIn: false })], scores: [] })),
      clock: { now: () => NOW },
    };
    const result = await exportProtocolsFn(
      { eventId: EVENT_ID, template: await buildTemplate(), absentText: "", includeAbsent: false, scopes: [both] },
      deps as never,
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(result.buffer) as never);
    const ws = wb.getWorksheet("Публичен Програмиране")!;
    for (let r = 1; r <= ws.rowCount; r++) expect(ws.getCell(`B${r}`).value).not.toBe("Борис Неявил");
  });

  test("„Публичен“ and „Общ“ list everyone by total, a pending result without a place, the absent last", async () => {
    const { wb } = await run(world(), await buildTemplate());
    for (const name of ["Публичен Програмиране", "Общ Програмиране"]) {
      const ws = wb.getWorksheet(name)!;
      // The pending one has the highest total so far, so it comes first.
      expect(col(ws, "B", 4, 8)).toEqual([
        "Анна Чакаща",
        "Иван Иванов",
        "Мария Петрова",
        "Георги Тодоров",
        "Борис Неявил",
      ]);
      expect([4, 5, 7].map((r) => ws.getCell(`A${r}`).value)).toEqual([null, 1, 3]);
      expect(ws.getCell("D4").value).toBe(9);
      expect(ws.getCell("F4").value).toBe(14);
      expect(ws.getCell("D8").value).toBe("не се явил");
      // The pending row is yellow, with a note on its first cell saying why.
      for (const c of ["A", "B", "D", "G"]) {
        expect((ws.getCell(`${c}4`).fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFFF2CC");
      }
      expect(ws.getCell("A4").note).toBe(
        "В очакване: оценката е завършена от 1 от нужните 2 членове на журито. Мястото ще се появи, когато оценят и останалите.",
      );
      expect((ws.getCell("A5").fill as ExcelJS.FillPattern | undefined)?.fgColor?.argb).not.toBe("FFFFF2CC");
      expect(ws.getCell("A5").note).toBeUndefined();
    }
  });

  test("„Общ“ repeats the signature rows per juror, alphabetically", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const ws = wb.getWorksheet("Общ Програмиране")!;
    // Data rows 4..8, blank 9, then two blocks.
    expect(ws.getCell("A10").value).toBe("Оценил:");
    expect(ws.getCell("A11").value).toBe("Анна Андонова");
    expect(ws.getCell("A12").value).toBe("Оценил:");
    expect(ws.getCell("A13").value).toBe("Борис Бояджиев");
    expect(ws.getCell("A14").value).toBe("Край на протокола");
  });

  test("a juror's sheet has only the participants they finished, with their own places", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const anna = wb.getWorksheet("Жури Андонова Програмиране")!;
    expect(col(anna, "B", 4, 7)).toEqual(["Иван Иванов", "Мария Петрова", "Георги Тодоров", null]);
    expect([anna.getCell("A4").value, anna.getCell("A6").value]).toEqual([1, 3]);
    expect(anna.getCell("F4").value).toBe(12);
    expect(anna.getCell("A8").value).toBe("Оценил:");
    expect(anna.getCell("A9").value).toBe("Анна Андонова");

    const boris = wb.getWorksheet("Жури Бояджиев Програмиране")!;
    // Борис finished the fourth participant too, with the highest result.
    expect(col(boris, "B", 4, 7)).toEqual(["Анна Чакаща", "Иван Иванов", "Мария Петрова", "Георги Тодоров"]);
    expect(col(boris, "A", 4, 7)).toEqual([1, 2, 2, 4]);
    expect(merges(boris)).toContain("A5:A6");
    expect(boris.getCell("D4").value).toBe(9);
    expect(boris.getCell("F4").value).toBe(14);
  });

  test("a group category lists every member on a row with the group's place", async () => {
    const opts = world({
      categories: [{ id: "cat", name: "Отбори", isGroup: true }],
      registrations: [
        person("m1", "Ана", "А", { groupId: "g1" }),
        person("m2", "Бора", "Б", { groupId: "g1" }),
        person("m3", "Вера", "В", { groupId: "g2" }),
      ],
      groups: [
        { id: "g1", categoryId: "cat", name: "Алфа" },
        { id: "g2", categoryId: "cat", name: "Бета" },
      ],
      maxExaminers: 1,
      jurors: { ja: { name: "Жури Едно" } },
      scores: ["m1", "m2", "m3"].flatMap((r, i) => [
        { r, c: "c1", juror: "ja", value: i < 2 ? 9 : 4 },
        { r, c: "c2", juror: "ja", value: i < 2 ? 4 : 1 },
      ]),
    });
    const template = await buildTemplate({
      tweak: (wb) => {
        wb.getWorksheet("Публичен")!.getCell("C4").value = "{{група участници}}";
      },
    });
    const { wb } = await run(opts, template, [{ ...both, internal: false }]);
    const ws = wb.getWorksheet("Публичен Отбори")!;
    expect(col(ws, "B", 4, 6)).toEqual(["Ана А", "Бора Б", "Вера В"]);
    expect(col(ws, "C", 4, 6)).toEqual(["Алфа", "Алфа", "Бета"]);
    expect(col(ws, "A", 4, 6)).toEqual([1, 1, 2]);
    expect(merges(ws)).toContain("A4:A5");
  });

  test("the participant number marker fills the code as text on every sheet, for group members and absent rows", async () => {
    const tweak = (wb: ExcelJS.Workbook) => {
      for (const ws of wb.worksheets) {
        ws.getCell("C3").value = "№";
        ws.getCell("C4").value = "{{ Номер на участника }}";
      }
    };
    const codes = ["007", "012", "100", "0042", "0099"];
    const base = world();
    const opts = world({
      registrations: base.registrations.map((r, i) => ({ ...r, code: codes[i]! })),
    });
    const { wb } = await run(opts, await buildTemplate({ tweak }));
    const pub = wb.getWorksheet("Публичен Програмиране")!;
    expect(col(pub, "C", 4, 8)).toEqual(["0042", "007", "012", "100", "0099"]);
    const overall = wb.getWorksheet("Общ Програмиране")!;
    expect(col(overall, "C", 4, 8)).toEqual(["0042", "007", "012", "100", "0099"]);
    const juror = wb.worksheets.find((w) => w.name.startsWith("Жури"))!;
    expect(juror.getCell("C4").value).toBe("007");

    const groups = world({
      categories: [{ id: "cat", name: "Отбори", isGroup: true }],
      registrations: [
        person("m1", "Ана", "А", { groupId: "g1", code: "0101" }),
        person("m2", "Бора", "Б", { groupId: "g1", code: "0102" }),
        person("m3", "Вера", "В", { groupId: "g2", code: "0103" }),
      ],
      groups: [
        { id: "g1", categoryId: "cat", name: "Алфа" },
        { id: "g2", categoryId: "cat", name: "Бета" },
      ],
      maxExaminers: 1,
      jurors: { ja: { name: "Жури Едно" } },
      scores: ["m1", "m2", "m3"].flatMap((r, i) => [
        { r, c: "c1", juror: "ja", value: i < 2 ? 9 : 4 },
        { r, c: "c2", juror: "ja", value: i < 2 ? 4 : 1 },
      ]),
    });
    const g = await run(groups, await buildTemplate({ tweak }));
    expect(col(g.wb.getWorksheet("Публичен Отбори")!, "C", 4, 6)).toEqual(["0101", "0102", "0103"]);
  });

  test("a picture is added to the workbook once and shared by every sheet", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const media = (wb.model as unknown as { media: unknown[] }).media;
    expect(media).toHaveLength(1);
    expect(wb.getWorksheet("Публичен Програмиране")!.getImages()).toHaveLength(1);
    const overall = wb.getWorksheet("Общ Програмиране")!;
    expect(overall.getImages()).toHaveLength(2);
    // The second picture was at row 9 of the template: it moves down with the 4 extra rows and the juror block.
    const lower = overall.getImages().map((i) => i.range.tl.nativeRow);
    expect(lower.sort((a, b) => a - b)[0]).toBe(0);
    expect(lower.sort((a, b) => a - b)[1]).toBe(8 + 4 + 2);
  });

  test("A4 when the template has no paper size; the template's orientation and paper otherwise", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const publicSheet = wb.getWorksheet("Публичен Програмиране")!;
    expect(publicSheet.pageSetup.paperSize).toBe(9);
    expect(publicSheet.pageSetup.orientation).toBe("landscape");
    expect(publicSheet.pageSetup.fitToPage).toBe(true);
    expect(wb.getWorksheet("Жури Андонова Програмиране")!.pageSetup.paperSize).toBe(5);
  });

  test("markers in rich text keep their runs' formatting; the footer name is filled", async () => {
    const { wb } = await run(world(), await buildTemplate());
    const ws = wb.getWorksheet("Публичен Програмиране")!;
    const value = ws.getCell("A1").value as ExcelJS.CellRichTextValue;
    expect(value.richText.map((r) => r.text)).toEqual(["Състезание ", "Програмиране"]);
    expect(value.richText[0]!.font?.bold).toBe(true);
    expect(value.richText[1]!.font?.italic).toBe(true);
    expect(value.richText[1]!.font?.size).toBe(12);
    expect(merges(ws)).toContain("A1:G1");
    expect((ws.getCell("A1").fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FF1F3864");

    const juror = wb.getWorksheet("Жури Андонова Програмиране")!;
    expect(juror.headerFooter.oddFooter).toBe("&CЖури: Анна Андонова");
    const overall = wb.getWorksheet("Общ Програмиране")!;
    expect(overall.headerFooter.oddFooter).toBe("&CПрограмиране");
  });

  test("a marker split over several rich-text runs is replaced as one", async () => {
    const template = await buildTemplate({
      tweak: (wb) => {
        wb.getWorksheet("Публичен")!.getCell("A2").value = {
          richText: [
            { text: "Група: {{възрастова ", font: { bold: true } },
            { text: "група}}!", font: { italic: true } },
          ],
        };
      },
    });
    const { wb } = await run(world(), template, [{ ...both, internal: false }]);
    const value = wb.getWorksheet("Публичен Програмиране")!.getCell("A2").value as ExcelJS.CellRichTextValue;
    expect(value.richText.map((r) => r.text).join("")).toBe("Група: !");
  });
});
