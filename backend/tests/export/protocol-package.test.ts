import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import { exportProtocolsFn } from "../../src/app/export/protocols/exportProtocolsFn";
import { EVENT_ID, makeWorld, type WorldOptions } from "./protocol-world";
import { buildTemplate } from "./protocol-template";

/**
 * What Excel checks when it opens a file, and what ExcelJS lets through: the order of the parts of a
 * sheet, merges that overlap, sheet names. Excel answers a violation with „We found a problem with some
 * content“, so these look at the written XML itself, not at what ExcelJS reads back.
 */

const person = (id: string, given: string, family: string, extra: object = {}) => ({
  id,
  given,
  family,
  categoryId: "cat",
  ...extra,
});

const world: WorldOptions = {
  registrations: [
    person("r1", "Иван", "Иванов"),
    person("r2", "Мария", "Петрова"),
    person("r3", "Георги", "Тодоров"),
    person("r4", "Анна", "Чакаща"),
    person("r5", "Борис", "Неявил", { turnedIn: false }),
    person("r6", "Дара", "Данева", { categoryId: "cat2" }),
    person("r7", "Евгени", "Енев", { categoryId: "cat2" }),
  ],
  categories: [
    { id: "cat", name: "Програмиране" },
    { id: "cat2", name: "Роботика" },
  ],
  criteria: [
    { id: "c1", name: "Идея", maxPoints: 10, position: 0 },
    { id: "c2", name: "Код", maxPoints: 5, position: 1 },
    { id: "c3", categoryId: "cat2", name: "Робот", maxPoints: 5 },
  ],
  maxExaminers: 2,
  jurors: { ja: { name: "Борис Бояджиев" }, jb: { name: "Анна Андонова" }, jc: { name: "Васил Василев" } },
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
    { r: "r6", c: "c3", juror: "jc", value: 3 },
    { r: "r7", c: "c3", juror: "jc", value: 3 },
  ],
};

const colNumber = (letters: string) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

function rect(ref: string) {
  const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(ref)!;
  return {
    left: colNumber(m[1]!),
    top: Number(m[2]),
    right: colNumber(m[3] ?? m[1]!),
    bottom: Number(m[4] ?? m[2]),
  };
}

/** The template as Google Sheets saves it: outline settings next to fit-to-page, merged header rows. */
const template = () =>
  buildTemplate({
    tweak: (wb) => {
      for (const ws of wb.worksheets) ws.properties.outlineProperties = { summaryBelow: false, summaryRight: false };
    },
  });

async function exported() {
  const deps = { ...makeWorld(world), clock: { now: () => new Date("2026-11-11T19:54:00Z") } };
  const both = { subcategoryId: null, public: true, internal: true };
  const result = await exportProtocolsFn(
    {
      eventId: EVENT_ID,
      template: await template(),
      absentText: "не се явил",
      scopes: [
        { categoryId: "cat", ...both },
        { categoryId: "cat2", ...both },
      ],
    },
    deps as never,
  );
  return JSZip.loadAsync(result.buffer);
}

describe("protocol workbook package", () => {
  test("every sheet's parts follow the schema's order", async () => {
    const zip = await exported();
    const files = Object.keys(zip.files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f));
    expect(files.length).toBe(7);
    for (const file of files) {
      const xml = await zip.file(file)!.async("string");
      // <sheetPr>: tabColor, outlinePr, pageSetUpPr.
      const sheetPr = /<sheetPr>(.*?)<\/sheetPr>/s.exec(xml)?.[1] ?? "";
      const order = ["tabColor", "outlinePr", "pageSetUpPr"];
      const seen = [...sheetPr.matchAll(/<(tabColor|outlinePr|pageSetUpPr)\b/g)].map((m) => order.indexOf(m[1]!));
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      // The worksheet's direct children.
      const sequence = [
        "sheetPr", "dimension", "sheetViews", "sheetFormatPr", "cols", "sheetData", "mergeCells",
        "printOptions", "pageMargins", "pageSetup", "headerFooter", "drawing", "legacyDrawing",
      ];
      const top = [...xml.replace(/<sheetPr>.*?<\/sheetPr>/s, "<sheetPr/>").replace(/<sheetData>.*<\/sheetData>/s, "<sheetData/>")
        .replace(/<(mergeCells|sheetViews|cols|headerFooter)\b.*?<\/\1>/gs, "<$1/>")
        .matchAll(/<(sheetPr|dimension|sheetViews|sheetFormatPr|cols|sheetData|mergeCells|printOptions|pageMargins|pageSetup|headerFooter|drawing|legacyDrawing)\b/g)]
        .map((m) => sequence.indexOf(m[1]!));
      expect(top).toEqual([...top].sort((a, b) => a - b));
    }
  });

  test("no two merged ranges overlap, none is a single cell", async () => {
    const zip = await exported();
    for (const file of Object.keys(zip.files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f))) {
      const xml = await zip.file(file)!.async("string");
      const refs = [...xml.matchAll(/<mergeCell ref="([^"]+)"/g)].map((m) => m[1]!);
      expect(Number(/<mergeCells count="(\d+)"/.exec(xml)?.[1] ?? 0)).toBe(refs.length);
      const rects = refs.map(rect);
      rects.forEach((a, i) => {
        expect(a.left < a.right || a.top < a.bottom).toBe(true);
        for (const b of rects.slice(i + 1)) {
          const apart = a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top;
          expect(apart).toBe(true);
        }
      });
    }
  });

  test("sheet names are valid for Excel and unique whatever the case", async () => {
    const zip = await exported();
    const xml = await zip.file("xl/workbook.xml")!.async("string");
    const names = [...xml.matchAll(/<sheet [^>]*\bname="([^"]*)"/g)].map((m) => m[1]!);
    expect(names.length).toBe(7);
    for (const name of names) {
      expect(name.length).toBeGreaterThan(0);
      expect(name.length).toBeLessThanOrEqual(31);
      expect(name).not.toMatch(/[\\/?*[\]:]/);
      expect(name).not.toMatch(/^'|'$/);
    }
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
  });
});
