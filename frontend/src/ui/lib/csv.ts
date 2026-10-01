/** RFC 4180 quoting: wrap in quotes and double any inner quote. */
function cell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(cell).join(","), ...rows.map((r) => r.map(cell).join(","))].join(
    "\r\n",
  );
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
