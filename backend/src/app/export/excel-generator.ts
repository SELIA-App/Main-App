import ExcelJS from "exceljs";
import type { ExportDefinition } from "./export-definition";

export interface GenerateWorkbookOptions {
  selectedColumnIds?: string[];
  sheetName?: string;
}

/**
 * Sanitizes a string for use as an Excel worksheet title (max 31 chars, no forbidden chars).
 */
export function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[:\\/?*\[\]]/g, "_").trim();
  return cleaned.slice(0, 31) || "Export";
}

/**
 * Generates an Excel (.xlsx) file buffer from an ExportDefinition and a list of data rows.
 */
export async function generateExcelWorkbook<TRow>(
  definition: ExportDefinition<TRow>,
  rows: TRow[],
  options?: GenerateWorkbookOptions,
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SELIA Platform";
  workbook.created = new Date();

  // 1. Determine active columns in the requested order
  const columnMap = new Map(definition.columns.map((col) => [col.id, col]));
  const activeColumns = options?.selectedColumnIds
    ? options.selectedColumnIds
        .map((id) => columnMap.get(id))
        .filter((col): col is NonNullable<typeof col> => col != null)
    : definition.columns.filter((c) => c.defaultSelected !== false);

  const sheetName = sanitizeSheetName(options?.sheetName || definition.sheetName);
  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", xSplit: 0, ySplit: 1, activeCell: "A2" }],
  });

  // 2. Set up column headers and widths
  worksheet.columns = activeColumns.map((col) => {
    const minWidth = Math.max((col.label?.length ?? 10) + 4, col.width ?? 12);
    return {
      header: col.label,
      key: col.id,
      width: Math.min(Math.max(minWidth, 12), 50),
    };
  });

  // 3. Style Header Row
  const headerRow = worksheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: "Segoe UI",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A8A" }, // Deep Navy
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E3A8A" } },
      bottom: { style: "medium", color: { argb: "FF0F172A" } },
      left: { style: "thin", color: { argb: "FF3B82F6" } },
      right: { style: "thin", color: { argb: "FF3B82F6" } },
    };
  });

  // 4. Populate Data Rows
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const rowData = rows[rowIndex];
    const rowValues: Record<string, unknown> = {};

    for (const col of activeColumns) {
      const val = col.getValue(rowData);
      rowValues[col.id] = val == null ? "" : val;
    }

    const row = worksheet.addRow(rowValues);
    row.height = 20;

    const isEven = rowIndex % 2 === 1;
    const bgArgb = isEven ? "FFF8FAFC" : "FFFFFFFF"; // subtle slate zebra

    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: "Segoe UI", size: 10 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: bgArgb },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });
  }

  // 5. Enable Auto-filter on the entire table
  if (activeColumns.length > 0) {
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: rows.length + 1, column: activeColumns.length },
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
