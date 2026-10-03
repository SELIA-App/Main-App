import { describe, expect, it } from "bun:test";
import ExcelJS from "exceljs";
import {
  generateExcelWorkbook,
  sanitizeSheetName,
} from "../../../src/app/export/excel-generator";
import type { ExportDefinition } from "../../../src/app/export/export-definition";

interface TestRow {
  id: string;
  name: string;
  score: number;
}

const testDefinition: ExportDefinition<TestRow> = {
  domain: "test",
  sheetName: "Test Sheet",
  columns: [
    {
      id: "id",
      label: "Номер",
      group: "identity",
      getValue: (r) => r.id,
      defaultSelected: true,
    },
    {
      id: "name",
      label: "Име",
      group: "identity",
      getValue: (r) => r.name,
      defaultSelected: true,
    },
    {
      id: "score",
      label: "Точки",
      group: "status",
      getValue: (r) => r.score,
      defaultSelected: false,
    },
  ],
};

describe("Excel Generator", () => {
  it("sanitizes sheet names exceeding 31 characters and strips invalid chars", () => {
    expect(sanitizeSheetName("Valid Sheet")).toBe("Valid Sheet");
    const longName = "This sheet name is way too long to be allowed in Excel";
    expect(sanitizeSheetName(longName).length).toBeLessThanOrEqual(31);
    expect(sanitizeSheetName("Test:Sheet/With?Bad*Chars")).toBe(
      "Test_Sheet_With_Bad_Chars",
    );
  });

  it("generates a valid .xlsx buffer with default columns", async () => {
    const rows: TestRow[] = [
      { id: "001", name: "Иван Иванов", score: 95 },
      { id: "002", name: "Мария Петрова", score: 88 },
    ];

    const buffer = await generateExcelWorkbook(testDefinition, rows);
    expect(buffer).toBeInstanceOf(Uint8Array);
    expect(buffer.length).toBeGreaterThan(0);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as any);

    const ws = wb.getWorksheet("Test Sheet");
    expect(ws).toBeDefined();

    // Headers should only be defaultSelected (Номер, Име)
    expect(ws!.getRow(1).getCell(1).value).toBe("Номер");
    expect(ws!.getRow(1).getCell(2).value).toBe("Име");
    expect(ws!.getRow(1).getCell(3).value).toBeNull();

    // Data rows
    expect(ws!.getRow(2).getCell(1).value).toBe("001");
    expect(ws!.getRow(2).getCell(2).value).toBe("Иван Иванов");
    expect(ws!.getRow(3).getCell(1).value).toBe("002");
    expect(ws!.getRow(3).getCell(2).value).toBe("Мария Петрова");

    // Frozen panes view
    expect(ws!.views[0]?.state).toBe("frozen");
    expect((ws!.views[0] as Partial<ExcelJS.WorksheetViewFrozen>)?.ySplit).toBe(1);
  });

  it("respects custom column selection and custom column order", async () => {
    const rows: TestRow[] = [{ id: "001", name: "Иван Иванов", score: 95 }];

    // Request order: score first, then name (id excluded)
    const buffer = await generateExcelWorkbook(testDefinition, rows, {
      selectedColumnIds: ["score", "name"],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as any);
    const ws = wb.getWorksheet("Test Sheet");

    expect(ws!.getRow(1).getCell(1).value).toBe("Точки");
    expect(ws!.getRow(1).getCell(2).value).toBe("Име");
    expect(ws!.getRow(1).getCell(3).value).toBeNull();

    expect(ws!.getRow(2).getCell(1).value).toBe(95);
    expect(ws!.getRow(2).getCell(2).value).toBe("Иван Иванов");
  });
});
