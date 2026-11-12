import type ExcelJS from "exceljs";
import {
  HEADER_FOOTER_MARKERS,
  MARKER_INSTEAD,
  MARKER_PATTERN,
  MARKERS,
  SHEET_NAMES,
  normalizeMarker,
  type SheetKind,
} from "./markers";

/** A rectangle of cells, 1-based and inclusive. */
export interface Rect {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export function columnLetters(col: number): string {
  let n = col;
  let out = "";
  while (n > 0) {
    const rest = (n - 1) % 26;
    out = String.fromCharCode(65 + rest) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function lettersToColumn(letters: string): number {
  return [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
}

/** "B3:D5" (with optional $) → rect; null when it is not one range. */
export function parseRange(range: string): Rect | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)(?::\$?([A-Za-z]+)\$?(\d+))?$/.exec(range.trim());
  if (!m) return null;
  const left = lettersToColumn(m[1]!);
  const top = Number(m[2]);
  return {
    left,
    top,
    right: m[3] ? lettersToColumn(m[3]) : left,
    bottom: m[4] ? Number(m[4]) : top,
  };
}

/** The text of a cell that can hold markers (string, rich text, hyperlink text); null otherwise. */
export function cellText(value: ExcelJS.CellValue): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("hyperlink" in value) {
      const text = (value as { text?: unknown }).text;
      if (typeof text === "string") return text;
      if (text && typeof text === "object" && "richText" in text) {
        return (text as { richText: { text: string }[] }).richText.map((r) => r.text).join("");
      }
    }
  }
  return null;
}

/** The merged ranges of a worksheet. */
export function mergesOf(ws: ExcelJS.Worksheet): Rect[] {
  const model = ws.model as unknown as { merges?: string[] };
  return (model.merges ?? [])
    .map(parseRange)
    .filter((r): r is Rect => r !== null);
}

/** Every cell that holds its own content (not the covered cells of a merge). */
export function eachOwnCell(
  ws: ExcelJS.Worksheet,
  visit: (cell: ExcelJS.Cell, row: number, col: number) => void,
) {
  ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      if (cell.type === 1 /* ExcelJS.ValueType.Merge */) return;
      visit(cell, rowNumber, colNumber);
    });
  });
}

export const HEADER_FOOTER_KEYS = [
  "oddHeader",
  "oddFooter",
  "evenHeader",
  "evenFooter",
  "firstHeader",
  "firstFooter",
] as const;

export interface SheetAnalysis {
  kind: SheetKind;
  ws: ExcelJS.Worksheet;
  maxRow: number;
  maxCol: number;
  merges: Rect[];
  /** The row with participant markers; null when missing. */
  sampleRow: number | null;
  /** „Общ“: the row with the juror's name, whose block repeats per juror. */
  nameRow: number | null;
  /** „Общ“: the column of the cell with the juror's name (the leftmost one in the name row). */
  nameCol: number | null;
  /** The one column with criterion markers; null when the sheet has none. */
  criterionCol: number | null;
  /** Columns of the sample row that hold the place marker. */
  placeCols: number[];
  /** Columns of the sample row that hold points (criteria and totals). */
  pointCols: number[];
  issues: string[];
}

interface Occurrence {
  marker: string;
  row: number;
  col: number;
}

const braced = (marker: string) => `{{${marker}}}`;

/** „Общ“'s signature marker: the row it is on repeats per juror. */
const JURORS_MARKER = "имена на журитата";

/** Reads one template sheet: where its markers are, and everything wrong with them. */
export function analyzeSheet(ws: ExcelJS.Worksheet, kind: SheetKind): SheetAnalysis {
  const sheet = `Лист „${SHEET_NAMES[kind]}“`;
  const issues: string[] = [];
  const merges = mergesOf(ws);
  const occurrences: Occurrence[] = [];

  eachOwnCell(ws, (cell, row, col) => {
    const text = cellText(cell.value);
    if (!text) return;
    for (const m of text.matchAll(MARKER_PATTERN)) {
      occurrences.push({ marker: normalizeMarker(m[1] ?? ""), row, col });
    }
  });

  let maxCol = ws.columnCount;
  let maxRow = ws.rowCount;
  for (const m of merges) {
    maxCol = Math.max(maxCol, m.right);
    maxRow = Math.max(maxRow, m.bottom);
  }

  const at = (o: Occurrence) => `${sheet}, клетка ${columnLetters(o.col)}${o.row}`;
  const known: Occurrence[] = [];
  for (const o of occurrences) {
    const def = MARKERS[o.marker];
    if (!def) {
      issues.push(`${at(o)}: непознат маркер „${braced(o.marker)}“.`);
    } else if (!def.sheets.includes(kind)) {
      const instead = MARKER_INSTEAD[o.marker]?.[kind];
      issues.push(
        `${at(o)}: маркерът „${braced(o.marker)}“ не се използва в този лист.` +
          (instead ? ` Използвайте „${braced(instead)}“.` : ""),
      );
    } else {
      known.push(o);
    }
  }

  // Page header and footer: only the facts about the sheet.
  const headerFooter = (ws.headerFooter ?? {}) as unknown as Record<string, unknown>;
  for (const key of HEADER_FOOTER_KEYS) {
    const text = headerFooter[key];
    if (typeof text !== "string") continue;
    for (const m of text.matchAll(MARKER_PATTERN)) {
      const marker = normalizeMarker(m[1] ?? "");
      const def = MARKERS[marker];
      const where = `${sheet}, колонтитул`;
      if (!def) issues.push(`${where}: непознат маркер „${braced(marker)}“.`);
      else if (kind === "overall" && (marker === "имена на журитата" || marker === "име на журито")) {
        issues.push(
          `${where}: „${braced(marker)}“ не може да е в колонтитул на листа „${SHEET_NAMES.overall}“, защото в него има много журита. Използвайте „${braced("имена на журитата")}“ в редовете за подпис под таблицата или „${braced("име на журито")}“ в колонтитула на листа „${SHEET_NAMES.juror}“.`,
        );
      } else if (!HEADER_FOOTER_MARKERS.has(marker) || !def.sheets.includes(kind)) {
        issues.push(`${where}: маркерът „${braced(marker)}“ не може да е в колонтитул на този лист.`);
      }
    }
  }

  // The sample row.
  const participantRows = known
    .filter((o) => MARKERS[o.marker]!.role === "participant")
    .map((o) => o.row);
  // The row with the most participant markers; a stray one elsewhere is reported on its own.
  const perRow = new Map<number, number>();
  for (const row of participantRows) perRow.set(row, (perRow.get(row) ?? 0) + 1);
  const sampleRow = participantRows.length
    ? [...perRow.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0]
    : null;
  if (sampleRow === null) {
    issues.push(
      `${sheet}: няма ред с маркери за участник (например „${braced("три имена")}“).`,
    );
  } else {
    for (const o of known) {
      const role = MARKERS[o.marker]!.role;
      if (
        (role === "participant" || role === "total" || role === "criterionPoints") &&
        o.row !== sampleRow
      ) {
        issues.push(
          `${at(o)}: „${braced(o.marker)}“ трябва да е в реда с участниците (ред ${sampleRow}).`,
        );
      }
    }
  }

  // The criterion column: one.
  const criterionCols = [
    ...new Set(
      known
        .filter((o) => {
          const role = MARKERS[o.marker]!.role;
          return role === "criterionHeader" || role === "criterionPoints";
        })
        .map((o) => o.col),
    ),
  ].sort((a, b) => a - b);
  if (criterionCols.length > 1) {
    issues.push(
      `${sheet}: маркерите за критерий са в различни колони (${criterionCols
        .map(columnLetters)
        .join(", ")}); трябва да са в една.`,
    );
  }
  const criterionCol = criterionCols[0] ?? null;

  // „Общ“: the signature block repeats per juror, so it sits under the table.
  let nameRow: number | null = null;
  let nameCol: number | null = null;
  if (kind === "overall") {
    const rows = [
      ...new Set(known.filter((o) => o.marker === JURORS_MARKER).map((o) => o.row)),
    ].sort((a, b) => a - b);
    if (rows.length > 1) {
      issues.push(
        `${sheet}: „${braced(JURORS_MARKER)}“ е на няколко реда (${rows.join(", ")}); трябва да е на един.`,
      );
    }
    nameRow = rows[0] ?? null;
    if (nameRow !== null && sampleRow !== null && nameRow - 1 <= sampleRow) {
      issues.push(
        `${sheet}: „${braced(JURORS_MARKER)}“ трябва да е под таблицата, с поне един ред между него и реда с участниците.`,
      );
      nameRow = null;
    }
    if (nameRow !== null) {
      nameCol = Math.min(
        ...known.filter((o) => o.marker === JURORS_MARKER && o.row === nameRow).map((o) => o.col),
      );
    }
  }

  const inSample = (o: Occurrence) => o.row === sampleRow;
  const placeCols = [
    ...new Set(known.filter((o) => inSample(o) && o.marker === "място в класирането").map((o) => o.col)),
  ];
  const pointCols = [
    ...new Set(
      known
        .filter((o) => {
          const role = MARKERS[o.marker]!.role;
          return inSample(o) && (role === "total" || role === "criterionPoints");
        })
        .map((o) => o.col),
    ),
  ].sort((a, b) => a - b);

  return {
    kind,
    ws,
    maxRow,
    maxCol,
    merges,
    sampleRow,
    nameRow,
    nameCol,
    criterionCol,
    placeCols,
    pointCols,
    issues,
  };
}

export interface TemplateNeeds {
  public: boolean;
  overall: boolean;
  juror: boolean;
}

export function findSheet(wb: ExcelJS.Workbook, kind: SheetKind): ExcelJS.Worksheet | undefined {
  const wanted = SHEET_NAMES[kind].toLowerCase();
  return wb.worksheets.find((ws) => ws.name.trim().toLowerCase() === wanted);
}

/** Checks the sheets the selection needs; every problem found is listed. */
export function analyzeTemplate(
  wb: ExcelJS.Workbook,
  needs: TemplateNeeds,
): { analyses: Map<SheetKind, SheetAnalysis>; issues: string[] } {
  const analyses = new Map<SheetKind, SheetAnalysis>();
  const issues: string[] = [];
  for (const kind of ["public", "overall", "juror"] as const) {
    if (!needs[kind]) continue;
    const ws = findSheet(wb, kind);
    if (!ws) {
      issues.push(`Липсва лист „${SHEET_NAMES[kind]}“.`);
      continue;
    }
    const analysis = analyzeSheet(ws, kind);
    analyses.set(kind, analysis);
    issues.push(...analysis.issues);
  }
  return { analyses, issues };
}

export interface SignatureLayout {
  /** True: the jurors go side by side; false: one below the other. */
  horizontal: boolean;
  /** The columns of the name cell (a merge or one cell), in template columns. */
  left: number;
  right: number;
  /** The first and last column of the table (the sample row), in template columns. */
  tableLeft: number;
  tableRight: number;
}

/**
 * „Общ“: how the signature block repeats. The table's columns are those of the sample row that hold a
 * value or a border. When the cell with the juror's name (one cell or a merge in the name row) does not
 * cover all of them, jurors go side by side; when it covers them all, one below the other.
 */
export function signatureLayout(analysis: SheetAnalysis): SignatureLayout | null {
  const { ws, sampleRow, nameRow, nameCol } = analysis;
  if (sampleRow === null || nameRow === null || nameCol === null) return null;

  let tableLeft = Infinity;
  let tableRight = 0;
  ws.getRow(sampleRow).eachCell({ includeEmpty: true }, (cell, col) => {
    const border = cell.style?.border as Record<string, unknown> | undefined;
    const filled = cell.type !== 1 && cell.value !== null && cell.value !== undefined && cell.value !== "";
    if (filled || (border && Object.values(border).some(Boolean))) {
      tableLeft = Math.min(tableLeft, col);
      tableRight = Math.max(tableRight, col);
    }
  });
  if (tableRight === 0) {
    tableLeft = 1;
    tableRight = analysis.maxCol;
  }

  const merge = analysis.merges.find(
    (m) => m.top <= nameRow && nameRow <= m.bottom && m.left <= nameCol && nameCol <= m.right,
  );
  // A name cell spanning several rows does not fit the two-row block: keep the vertical layout.
  const tall = merge !== undefined && (merge.top !== nameRow || merge.bottom !== nameRow);
  const left = merge ? merge.left : nameCol;
  const right = merge ? merge.right : nameCol;
  const wholeWidth = left <= tableLeft && right >= tableRight;
  return { horizontal: !wholeWidth && !tall, left, right, tableLeft, tableRight };
}
