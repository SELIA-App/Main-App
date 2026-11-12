import { describe, expect, test } from "bun:test";
import ExcelJS from "exceljs";
import { exportProtocolsFn, type ProtocolSelection } from "../../src/app/export/protocols/exportProtocolsFn";
import { EVENT_ID, makeWorld, type WorldOptions } from "./protocol-world";

/** „Общ“: the jurors' signatures side by side when the name cell is narrower than the table. */

const NOW = new Date("2026-11-11T19:54:00Z");
const MARKERS = [
  "{{място в класирането}}",
  "{{три имена}}",
  "{{кратко име на училището}}",
  "{{средни точки по критерия}}",
  "{{среден сбор от журитата}}",
  "{{общ резултат}}",
];
const JUROR_NAMES = ["Анна Андонова", "Борис Бояджиев", "Васил Василев", "Георги Георгиев", "Даниела Димова"];

const world = (jurors: number): WorldOptions => ({
  registrations: [
    { id: "r1", given: "Иван", family: "Иванов", categoryId: "cat" },
    { id: "r2", given: "Мария", family: "Петрова", categoryId: "cat" },
    { id: "r3", given: "Борис", family: "Неявил", categoryId: "cat", turnedIn: false },
  ],
  criteria: [
    { id: "c1", name: "Идея", maxPoints: 10, position: 0 },
    { id: "c2", name: "Код", maxPoints: 5, position: 1 },
  ],
  maxExaminers: 2,
  jurors: Object.fromEntries(JUROR_NAMES.slice(0, jurors).map((name, i) => [`j${i}`, { name }])),
  assignments: JUROR_NAMES.slice(0, jurors).map((_, i) => ({ juror: `j${i}`, categoryId: "cat" })),
  scores: jurors
    ? [
        { r: "r1", c: "c1", juror: "j0", value: 8 },
        { r: "r1", c: "c2", juror: "j0", value: 4 },
      ]
    : [],
});

interface Shape {
  /** Template columns of the table (5: A..E, the criterion in D; 6 adds F). */
  cols: 5 | 6;
  /** The name cell (and the sign-on cell above it): a merge across these columns, or one cell. */
  name: [number, number];
  /** A merge in „Общ“ beside the name cell, as layout templates often have. */
  beside?: string;
}

/**
 * Rows: 4 sample, 6 sign-on („Оценил:“ in A, a bottom-bordered cell, height 30), 7 name (bold),
 * 8 „Край на протокола“. The criterion column D is repeated twice.
 */
async function template({ cols, name: [left, right], beside }: Shape): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  for (const sheet of ["Публичен", "Общ", "Жури"] as const) {
    const ws = wb.addWorksheet(sheet);
    ws.getCell("A1").value = "{{категория}}";
    ws.getCell("D3").value = "{{име на критерия}} (макс. {{максимални точки на критерия}})";
    MARKERS.slice(0, cols).forEach((m, i) => {
      ws.getCell(4, i + 1).value = juror(sheet, m);
      ws.getCell(4, i + 1).border = { top: { style: "thin" }, bottom: { style: "thin" } };
    });
    if (sheet === "Публичен") continue;
    ws.getCell("A6").value = "Оценил:";
    ws.getRow(6).height = 30;
    for (let c = left; c <= right; c++) ws.getCell(6, c).border = { bottom: { style: "thin" } };
    ws.getCell(7, left).value = sheet === "Общ" ? "{{имена на журитата}}" : "{{име на журито}}";
    ws.getCell(7, left).font = { bold: true };
    if (sheet === "Общ" && right > left) {
      ws.mergeCells(6, left, 6, right);
      ws.mergeCells(7, left, 7, right);
    }
    if (sheet === "Общ" && beside) ws.mergeCells(beside);
    ws.getCell("A8").value = "Край на протокола";
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

const juror = (sheet: string, marker: string) =>
  sheet === "Жури"
    ? marker.replace("средни точки по", "точки на журито по").replace("среден сбор от журитата", "резултат на журито").replace("общ резултат", "клас")
    : marker;

async function overall(jurors: number, shape: Shape) {
  const deps = { ...makeWorld(world(jurors)), clock: { now: () => NOW } };
  const selection: ProtocolSelection = { categoryId: "cat", subcategoryId: null, public: true, internal: true };
  const result = await exportProtocolsFn(
    { eventId: EVENT_ID, template: await template(shape), absentText: "не се явил", scopes: [selection] },
    deps as never,
  );
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(result.buffer) as never);
  return wb;
}

const merges = (ws: ExcelJS.Worksheet) => (ws.model as unknown as { merges: string[] }).merges;
const value = (ws: ExcelJS.Worksheet, ref: string) => ws.getCell(ref).value;
const col = (ws: ExcelJS.Worksheet, c: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => value(ws, `${c}${from + i}`));

function expectNoOverlap(ws: ExcelJS.Worksheet) {
  const rects = merges(ws).map((ref) => {
    const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(ref)!;
    const n = (s: string) => [...s].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
    return { l: n(m[1]!), t: Number(m[2]), r: n(m[3]!), b: Number(m[4]) };
  });
  rects.forEach((a, i) => {
    for (const b of rects.slice(i + 1)) {
      expect(a.r < b.l || b.r < a.l || a.b < b.t || b.b < a.t).toBe(true);
    }
  });
}

// Sample rows 4..6 (two ranked, one absent), template row 5 -> 7, sign-on 6 -> 8, name 7 -> 9.
describe("„Общ“ signatures side by side", () => {
  test("three jurors that fit stand in one pair of rows, with the block's styles and merges", async () => {
    const ws = (await overall(3, { cols: 6, name: [2, 3] })).getWorksheet("Общ Програмиране")!;
    expect(value(ws, "A8")).toBe("Оценил:");
    expect([value(ws, "B9"), value(ws, "D9"), value(ws, "F9")]).toEqual(JUROR_NAMES.slice(0, 3));
    for (const ref of ["B8", "C8", "D8", "E8", "F8", "G8"]) expect(ws.getCell(ref).border.bottom?.style).toBe("thin");
    expect(ws.getCell("D9").font.bold).toBe(true);
    expect(ws.getRow(8).height).toBe(30);
    for (const ref of ["B8:C8", "D8:E8", "F8:G8", "B9:C9", "D9:E9", "F9:G9"]) expect(merges(ws)).toContain(ref);
    expect(value(ws, "A10")).toBe("Край на протокола");
    expect(value(ws, "A11")).toBeNull();
    expectNoOverlap(ws);
  });

  test("jurors that do not fit continue on a new pair of rows from the name cell's column", async () => {
    const ws = (await overall(5, { cols: 5, name: [2, 3] })).getWorksheet("Общ Програмиране")!;
    // The table is A..F: room for two blocks (B:C, D:E) per row.
    expect([value(ws, "B9"), value(ws, "D9")]).toEqual(JUROR_NAMES.slice(0, 2));
    expect([value(ws, "B11"), value(ws, "D11")]).toEqual(JUROR_NAMES.slice(2, 4));
    expect([value(ws, "B13"), value(ws, "D13")]).toEqual([JUROR_NAMES[4], null]);
    for (const row of [8, 10, 12]) {
      expect(ws.getRow(row).height).toBe(30);
      expect(ws.getCell(`B${row}`).border.bottom?.style).toBe("thin");
    }
    expect(ws.getCell("D12").border?.bottom?.style).toBeUndefined();
    expect(ws.getCell("B11").font.bold).toBe(true);
    for (const ref of ["B10:C10", "D10:E10", "B11:C11", "D11:E11", "B12:C12", "B13:C13"]) {
      expect(merges(ws)).toContain(ref);
    }
    expect(merges(ws)).not.toContain("D12:E12");
    // What is below moves down by the wrapped rows.
    expect(value(ws, "A14")).toBe("Край на протокола");
    expectNoOverlap(ws);
  });

  test("a name cell in the criterion column takes one column per juror, not one per criterion", async () => {
    // D is the criterion column (two criteria: D, E); the table runs to F, so D, E and F hold names.
    const ws = (await overall(5, { cols: 5, name: [4, 4] })).getWorksheet("Общ Програмиране")!;
    expect([value(ws, "D9"), value(ws, "E9"), value(ws, "F9")]).toEqual(JUROR_NAMES.slice(0, 3));
    expect([value(ws, "D11"), value(ws, "E11"), value(ws, "F11")]).toEqual([JUROR_NAMES[3], JUROR_NAMES[4], null]);
    expect(ws.getCell("E8").border.bottom?.style).toBe("thin");
    expect(ws.getCell("F10").border?.bottom?.style).toBeUndefined();
    expect(value(ws, "A12")).toBe("Край на протокола");
    expectNoOverlap(ws);
  });

  test("„Жури“ shows the name once when it is in the criterion column", async () => {
    const wb = await overall(1, { cols: 5, name: [4, 4] });
    const ws = wb.worksheets.find((w) => w.name.startsWith("Жури"))!;
    expect([value(ws, "D7"), value(ws, "E7")]).toEqual([JUROR_NAMES[0], null]);
  });

  test("a merge beside the name cell does not hide the jurors that go there", async () => {
    // B is the name cell; C:F is merged on the name row, D:F on the sign-on row and the name row.
    for (const beside of ["C7:F7", "D6:F7"]) {
      const ws = (await overall(5, { cols: 5, name: [2, 2], beside })).getWorksheet("Общ Програмиране")!;
      expect(["B9", "C9", "D9", "E9", "F9", "G9"].map((ref) => value(ws, ref))).toEqual([...JUROR_NAMES, null]);
      for (const ref of ["C9", "D9", "E9", "F9"]) expect(ws.getCell(ref).isMerged).toBe(false);
      expectNoOverlap(ws);
    }
  });

  test("„Оценил:“ stays once, in the first pair of rows", async () => {
    const ws = (await overall(5, { cols: 5, name: [2, 3] })).getWorksheet("Общ Програмиране")!;
    expect(col(ws, "A", 8, 13)).toEqual(["Оценил:", null, null, null, null, null]);
  });

  test("a name cell across the whole table keeps the jurors one below the other", async () => {
    const ws = (await overall(3, { cols: 6, name: [1, 6] })).getWorksheet("Общ Програмиране")!;
    expect(col(ws, "A", 8, 14)).toEqual([
      "Оценил:", JUROR_NAMES[0], "Оценил:", JUROR_NAMES[1], "Оценил:", JUROR_NAMES[2], "Край на протокола",
    ]);
    expectNoOverlap(ws);
  });

  test("without jurors the block is printed once with an empty name", async () => {
    const ws = (await overall(0, { cols: 6, name: [2, 3] })).getWorksheet("Общ Програмиране")!;
    expect(value(ws, "A8")).toBe("Оценил:");
    expect(value(ws, "B9") ?? "").toBe("");
    expect(value(ws, "A10")).toBe("Край на протокола");
  });

  test("„Жури“ is filled once", async () => {
    const wb = await overall(3, { cols: 6, name: [2, 3] });
    const ws = wb.getWorksheet("Жури Анна Програмиране") ?? wb.worksheets.find((w) => w.name.startsWith("Жури"))!;
    expect(ws.getCell("B7").value).toBeTruthy();
    expect(col(ws, "A", 6, 8)).toContain("Оценил:");
  });
});
