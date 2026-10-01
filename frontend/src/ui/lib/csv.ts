/** RFC 4180 quoting: wrap in quotes and double any inner quote. */
function cell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

export interface CsvOptions {
  /**
   * Excel infers long digit strings in CSV files as numbers. Cells at these
   * indexes are emitted as escaped string-literal formulas so identifiers keep
   * their full value, leading zeroes, and optional `+` prefix.
   */
  excelTextColumnIndexes?: ReadonlySet<number>;
}

function excelText(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (s.length === 0) return "";

  // Doubling quotes keeps the value inside the Excel string literal and
  // prevents user-controlled content from breaking out into a formula.
  return `="${s.replace(/"/g, '""')}"`;
}

export function toCsv(
  headers: string[],
  rows: unknown[][],
  options: CsvOptions = {},
): string {
  const { excelTextColumnIndexes } = options;
  return [
    headers.map(cell).join(","),
    ...rows.map((row) =>
      row
        .map((value, index) =>
          cell(excelTextColumnIndexes?.has(index) ? excelText(value) : value),
        )
        .join(","),
    ),
  ].join("\r\n");
}

/**
 * Trigger a browser download. `﻿` (BOM) is required so Excel opens the
 * Cyrillic column values as UTF-8 rather than mojibake.
 */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([`﻿${csv}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Deferred: revoking synchronously right after click() has historically
  // broken the download in some WebKit versions.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
