import ExcelJS from "exceljs";
import {
  MARKERS,
  replaceMarkers,
  replaceMarkersInRuns,
  standaloneMarker,
  type MarkerValue,
  type Resolve,
  type SheetKind,
} from "./markers";
import type {
  JurorProtocol,
  ParticipantInfo,
  PendingReason,
  ProtocolCriterion,
  ScopeProtocolData,
} from "./protocolData";
import { buildSheetNames, shortJurorName } from "./sheetNames";
import {
  HEADER_FOOTER_KEYS,
  cellText,
  columnLetters,
  parseRange,
  signatureLayout,
  type Rect,
  type SheetAnalysis,
} from "./templateSheet";

export interface FillScope {
  data: ScopeProtocolData;
  /** „Публичен“. */
  public: boolean;
  /** „Общ“ and every juror's „Жури“. */
  internal: boolean;
}

export interface FillOptions {
  /** The text of an absent participant's merged cell. */
  absentText: string;
  /** false: the absent are left out of „Публичен“ and „Общ“. */
  includeAbsent: boolean;
  now: Date;
}

const A4 = 9;
const clone = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

/** One participant row of a sheet, whatever the sheet. */
interface DataRow {
  kind: "ranked" | "pending" | "absent";
  participant: ParticipantInfo;
  place: number | null;
  /** Points per criterion id. */
  points: Record<string, number>;
  jurySum: number | null;
  automaticSum: number | null;
  total: number | null;
  /** A juror's own result. */
  result: number | null;
  /** Why a pending row has no place: the note on its first cell. */
  note: string | null;
}

/** The light yellow of a pending row, so it stands out as not final. */
const PENDING_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFF2CC" },
};

/** The note of a pending row: why it has no place yet. */
export function pendingNote(reason: PendingReason): string {
  switch (reason.kind) {
    case "jury":
      return `В очакване: оценката е завършена от ${reason.finished} от нужните ${reason.needed} членове на журито. Мястото ще се появи, когато оценят и останалите.`;
    case "automatic":
      return "В очакване: още няма автоматични точки за някой от критериите.";
    case "group_not_coming":
      return "В очакване: член на групата е отбелязан „Няма да дойде“. Групата няма място, докато той не бъде махнат от нея или отбелязването не бъде махнато.";
  }
}

const blank = (participant: ParticipantInfo, kind: DataRow["kind"]): DataRow => ({
  kind,
  participant,
  place: null,
  points: {},
  jurySum: null,
  automaticSum: null,
  total: null,
  result: null,
  note: null,
});

function dataRowsOf(
  kind: SheetKind,
  data: ScopeProtocolData,
  includeAbsent: boolean,
  juror?: JurorProtocol,
): DataRow[] {
  if (kind === "juror") {
    return (juror?.rows ?? []).map((r) => ({
      ...blank(r.participant, "ranked"),
      place: r.place,
      points: r.points,
      result: r.result,
    }));
  }
  const result = (row: ScopeProtocolData["ranked"][number], k: DataRow["kind"]): DataRow => ({
    ...blank(row.participant, k),
    place: row.place,
    points: row.criteria,
    jurySum: row.jurySum,
    automaticSum: row.automaticSum,
    total: row.total,
    note: row.pendingReason ? pendingNote(row.pendingReason) : null,
  });
  // „Публичен“ and „Общ“ list everyone: by total, the absent last (unless left out).
  return [
    ...data.results.map((r) => result(r, r.place === null ? "pending" : "ranked")),
    ...(includeAbsent ? data.absent.map((p) => blank(p, "absent")) : []),
  ];
}

interface Context {
  header: Record<string, MarkerValue>;
  row?: DataRow;
  criterion?: ProtocolCriterion;
}

function resolveMarker(name: string, ctx: Context): MarkerValue {
  if (name in ctx.header) return ctx.header[name];
  const c = ctx.criterion;
  if (c) {
    if (name === "име на критерия") return c.name;
    if (name === "максимални точки на критерия") return c.maxPoints;
  }
  const row = ctx.row;
  if (!row) return null;
  const p = row.participant;
  switch (name) {
    case "средни точки по критерия":
    case "точки на журито по критерия":
      return c ? (row.points[c.id] ?? null) : null;
    case "място в класирането":
      return row.place;
    case "номер на участника":
      return p.code;
    case "три имена":
      return p.fullName;
    case "три имена със съкратено бащино":
      return p.abbreviatedName;
    case "училище":
      return p.schoolFullName;
    case "кратко име на училището":
      return p.schoolShortName;
    case "населено място на училището":
      return p.schoolSettlement;
    case "населено място на участника":
      return p.participantSettlement;
    case "клас":
      return p.grade;
    case "група участници":
      return p.groupName;
    case "среден сбор от журитата":
      return row.jurySum;
    case "точки от автоматичните критерии":
      return row.automaticSum;
    case "общ резултат":
      return row.total;
    case "резултат на журито":
      return row.result;
    default:
      return null;
  }
}

/** A cell's new value, or its old one when it holds no marker. */
function fillValue(
  value: ExcelJS.CellValue,
  resolve: Resolve,
): { value: ExcelJS.CellValue; numFmt?: string } {
  const text = cellText(value);
  if (text === null || !text.includes("{{")) return { value };
  const alone = standaloneMarker(text);
  const def = alone ? MARKERS[alone] : undefined;
  if (alone && def?.numeric) {
    const v = resolve(alone);
    return typeof v === "number"
      ? { value: v, numFmt: def.numeric === "points" ? "0.00" : "0" }
      : { value: null };
  }
  if (typeof value === "string") return { value: replaceMarkers(value, resolve) };
  if (typeof value === "object" && value !== null) {
    if ("richText" in value) {
      return { value: { richText: replaceMarkersInRuns(value.richText, resolve) } };
    }
    if ("hyperlink" in value) {
      const link = value as { text?: unknown };
      const t = link.text;
      if (typeof t === "string") {
        return { value: { ...value, text: replaceMarkers(t, resolve) } as ExcelJS.CellValue };
      }
      if (t && typeof t === "object" && "richText" in t) {
        const runs = replaceMarkersInRuns((t as { richText: { text: string }[] }).richText, resolve);
        return { value: { ...value, text: { richText: runs } } as unknown as ExcelJS.CellValue };
      }
    }
  }
  return { value };
}

interface OutRow {
  tpl: number;
  seg: number;
  rep: number;
  data?: DataRow;
  /** The jurors signing in this row, left to right (one, or none when the scope has no jurors). */
  slots?: (JurorProtocol | undefined)[];
}

interface Segment {
  rows: number[];
  reps: number;
  role: "plain" | "data" | "block";
  /** A block's jurors per repetition: 1 below each other, more side by side. */
  perRow?: number;
}

interface RectPlan extends Rect {
  priority: number;
}

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(to - from + 1, 0) }, (_, i) => from + i);

interface SheetPlan {
  kind: SheetKind;
  data: ScopeProtocolData;
  juror?: JurorProtocol;
  name: string;
}

function planSheets(scopes: FillScope[]): SheetPlan[] {
  const plans: Omit<SheetPlan, "name">[] = [];
  const labels: { prefix: string; label: string }[] = [];
  for (const scope of scopes) {
    const label = [scope.data.scope.categoryName, scope.data.scope.subcategoryName]
      .filter(Boolean)
      .join(" ");
    if (scope.public) {
      plans.push({ kind: "public", data: scope.data });
      labels.push({ prefix: "Публичен", label });
    }
    if (scope.internal) {
      plans.push({ kind: "overall", data: scope.data });
      labels.push({ prefix: "Общ", label });
      for (const juror of scope.data.jurors) {
        plans.push({ kind: "juror", data: scope.data, juror });
        labels.push({ prefix: `Жури ${shortJurorName(juror.name)}`, label });
      }
    }
  }
  const names = buildSheetNames(labels);
  return plans.map((p, i) => ({ ...p, name: names[i]! }));
}

/**
 * Copies the template's sheets cell by cell into a new workbook, once per
 * sheet plan, replacing the markers (see `markers.ts`). The template has
 * already been checked by `analyzeTemplate`.
 */
export function fillProtocolTemplate(
  template: ExcelJS.Workbook,
  analyses: Map<SheetKind, SheetAnalysis>,
  scopes: FillScope[],
  options: FillOptions,
): ExcelJS.Workbook {
  const out = new ExcelJS.Workbook();
  out.creator = "SELIA";
  out.created = options.now;
  out.modified = options.now;

  // A picture is added to the workbook once and shared by every sheet.
  const imageIds = new Map<number, number>();
  const outImageId = (templateId: number): number | null => {
    const known = imageIds.get(templateId);
    if (known !== undefined) return known;
    const media = template.getImage(templateId) as
      | { buffer?: Buffer; base64?: string; extension?: string }
      | undefined;
    if (!media) return null;
    const id = out.addImage(media as never);
    imageIds.set(templateId, id);
    return id;
  };

  for (const plan of planSheets(scopes)) {
    renderSheet(out, plan, analyses.get(plan.kind)!, outImageId, options);
  }
  return out;
}

function renderSheet(
  out: ExcelJS.Workbook,
  plan: SheetPlan,
  analysis: SheetAnalysis,
  outImageId: (templateId: number) => number | null,
  options: FillOptions,
) {
  const { kind, data, juror } = plan;
  const tws = analysis.ws;
  const criteria = data.criteria;
  const dataRows = dataRowsOf(kind, data, options.includeAbsent, juror);
  const jurors = data.jurors;
  const sampleRow = analysis.sampleRow!;
  const nameRow = analysis.nameRow;

  // The columns: the criterion column is repeated per criterion.
  const critCol = analysis.criterionCol;
  const n = criteria.length;
  const colStart = (c: number) => (critCol === null || c <= critCol ? c : c + n - 1);
  const colEnd = (c: number) =>
    critCol === null || c < critCol ? c : c === critCol ? critCol + n - 1 : c + n - 1;
  const colTargets = (c: number) =>
    critCol !== null && c === critCol ? range(critCol, critCol + n - 1) : [colStart(c)];

  // Which template rows come out how many times.
  const maxRow = analysis.maxRow;
  const segments: Segment[] = [];
  const push = (rows: number[], reps: number, role: Segment["role"], perRow?: number) => {
    if (rows.length) segments.push({ rows, reps, role, perRow });
  };
  // „Общ“ signatures: side by side as many as fit the table's width, else one below the other.
  const layout = kind === "overall" && nameRow !== null ? signatureLayout(analysis) : null;
  // The signature rows have no criteria: a single cell in the criterion column is one column
  // there, not one per criterion (a merge across it still spans them all).
  const signatureRows = new Set(kind === "overall" && nameRow !== null ? [nameRow - 1, nameRow] : []);
  const nameInCriterionCol =
    layout !== null && critCol !== null && layout.left === critCol && layout.right === critCol;
  const blockLeft = layout ? colStart(layout.left) : 0;
  const blockWidth = layout ? (nameInCriterionCol ? 1 : colEnd(layout.right) - blockLeft + 1) : 0;
  const perRow =
    layout?.horizontal
      ? Math.max(1, Math.floor((colEnd(layout.tableRight) - blockLeft + 1) / blockWidth))
      : 1;
  const horizontal = layout?.horizontal === true;
  push(range(1, sampleRow - 1), 1, "plain");
  push([sampleRow], dataRows.length, "data");
  if (kind === "overall" && nameRow !== null) {
    push(range(sampleRow + 1, nameRow - 2), 1, "plain");
    push([nameRow - 1, nameRow], Math.max(Math.ceil(jurors.length / perRow), 1), "block", perRow);
    push(range(nameRow + 1, maxRow), 1, "plain");
  } else {
    push(range(sampleRow + 1, maxRow), 1, "plain");
  }

  const outRows: OutRow[] = [];
  const segOf = new Map<number, number>();
  const occ = new Map<string, number>();
  const firstOut = new Map<number, number>();
  const lastOut = new Map<number, number>();
  const topOf = new Map<number, number>();
  const bottomOf = new Map<number, number>();
  segments.forEach((seg, si) => {
    for (const t of seg.rows) segOf.set(t, si);
    if (seg.reps === 0) {
      for (const t of seg.rows) {
        topOf.set(t, outRows.length + 1);
        bottomOf.set(t, outRows.length);
      }
    }
    for (let rep = 0; rep < seg.reps; rep++) {
      for (const t of seg.rows) {
        outRows.push({
          tpl: t,
          seg: si,
          rep,
          data: seg.role === "data" ? dataRows[rep] : undefined,
          slots:
            seg.role === "block"
              ? Array.from({ length: Math.max(Math.min(perRow, jurors.length - rep * perRow), 1) }, (_, k) =>
                  jurors[rep * perRow + k],
                )
              : undefined,
        });
        const index = outRows.length;
        occ.set(`${t}:${rep}`, index);
        if (!firstOut.has(t)) firstOut.set(t, index);
        lastOut.set(t, index);
      }
    }
  });
  for (const [t, v] of firstOut) topOf.set(t, v);
  for (const [t, v] of lastOut) bottomOf.set(t, v);
  const mapRowTop = (t: number) => topOf.get(t) ?? outRows.length + 1;
  const mapRowBottom = (t: number) => bottomOf.get(t) ?? outRows.length;

  // Header facts; the juror's name fills the signature rows of „Общ“ (per juror) and the „Жури“ footer
  // (the template check allows it in no other header or footer).
  const baseHeader: Record<string, MarkerValue> = {
    "категория": data.scope.categoryName,
    "възрастова група": data.scope.subcategoryName ?? "",
  };
  const headerOf = (name: string | undefined): Record<string, MarkerValue> => ({
    ...baseHeader,
    ...(kind === "juror" ? { "име на журито": name ?? "" } : {}),
    ...(kind === "overall" ? { "имена на журитата": name ?? "" } : {}),
  });
  const footerHeader = headerOf(juror?.name);

  const replaceInFooter = (text: unknown) =>
    typeof text === "string"
      ? replaceMarkers(text, (name) => resolveMarker(name, { header: footerHeader }))
      : text;
  const headerFooter = (clone(tws.headerFooter) ?? {}) as unknown as Record<string, unknown>;
  for (const key of HEADER_FOOTER_KEYS) {
    if (key in headerFooter) headerFooter[key] = replaceInFooter(headerFooter[key]);
  }

  const pageSetup = clone(tws.pageSetup) as ExcelJS.PageSetup;
  pageSetup.paperSize = (pageSetup.paperSize ?? A4) as ExcelJS.PaperSize;
  if (typeof pageSetup.printArea === "string") {
    const area = parseRange(pageSetup.printArea);
    if (area) {
      const top = mapRowTop(area.top);
      const bottom = Math.max(mapRowBottom(area.bottom), top);
      const left = colStart(area.left);
      const right = Math.max(colEnd(area.right), left);
      pageSetup.printArea = `${columnLetters(left)}${top}:${columnLetters(right)}${bottom}`;
    }
  }
  const titles = (pageSetup as { printTitlesRow?: string }).printTitlesRow;
  if (typeof titles === "string") {
    const m = /^(\d+):(\d+)$/.exec(titles);
    if (m) {
      (pageSetup as { printTitlesRow?: string }).printTitlesRow =
        `${mapRowTop(Number(m[1]))}:${Math.max(mapRowBottom(Number(m[2])), mapRowTop(Number(m[1])))}`;
    }
  }

  // ExcelJS writes <pageSetUpPr> before <outlinePr> in <sheetPr>, against the schema's order
  // (tabColor, outlinePr, pageSetUpPr), and Excel offers to "repair" such a file. A template saved by
  // Google Sheets carries both, so the outline settings (summary rows; there is no grouping) are left out.
  const properties = clone(tws.properties) as Partial<ExcelJS.WorksheetProperties>;
  delete properties.outlineProperties;

  const ws = out.addWorksheet(plan.name, {
    properties,
    pageSetup,
    headerFooter: headerFooter as unknown as ExcelJS.HeaderFooter,
    views: clone(tws.views),
  });

  // Column widths.
  const maxCol = analysis.maxCol;
  for (let c = 1; c <= maxCol; c++) {
    const source = tws.getColumn(c);
    for (const target of colTargets(c)) {
      const column = ws.getColumn(target);
      if (source.width !== undefined) column.width = source.width;
      if (source.hidden) column.hidden = true;
    }
  }

  // Rows and cells.
  const dataOutRows: number[] = [];
  const absentSpans: RectPlan[] = [];
  const pointLeft = analysis.pointCols.length ? colStart(Math.min(...analysis.pointCols)) : null;
  const pointRight = analysis.pointCols.length ? colEnd(Math.max(...analysis.pointCols)) : null;

  outRows.forEach((spec, i) => {
    const rowNumber = i + 1;
    const trow = tws.getRow(spec.tpl);
    const orow = ws.getRow(rowNumber);
    if (trow.height !== undefined) orow.height = trow.height;
    if (trow.hidden) orow.hidden = true;
    if (spec.data) dataOutRows.push(rowNumber);
    const absent = spec.data?.kind === "absent";
    const pending = spec.data?.kind === "pending";
    // The note of a pending row goes on its first cell.
    const noteCells: ExcelJS.Cell[] = [];

    // Side by side, the jurors after the first copy only the name block; what is left or right of it
    // („Оценил:“) stays in the first row pair.
    const onlyBlock = horizontal && spec.slots !== undefined && spec.rep > 0;
    const copies = spec.slots ? spec.slots.length : 1;
    for (let slot = 0; slot < copies; slot++) {
      const shift = slot * blockWidth;
      const header = headerOf(spec.slots ? spec.slots[slot]?.name : juror?.name);
      for (let c = 1; c <= maxCol; c++) {
        const inBlock = layout !== null && c >= layout.left && c <= layout.right;
        if (slot > 0 || onlyBlock) {
          if (!inBlock) continue;
        }
        const tcell = trow.findCell(c);
        if (!tcell) continue;
        const isSlave = tcell.type === ExcelJS.ValueType.Merge;
        // Below the table there are no criteria: a value in the criterion column is written once
        // (its style still spans the repeated columns, except in „Общ“'s signature rows).
        const below = spec.tpl > sampleRow;
        const targets = signatureRows.has(spec.tpl) ? [colStart(c)] : colTargets(c);
        targets.forEach((target, k) => {
          const ctx: Context = {
            header,
            row: spec.data,
            criterion: critCol !== null && c === critCol ? criteria[k] : undefined,
          };
          const { value, numFmt } = isSlave
            ? { value: null as ExcelJS.CellValue, numFmt: undefined }
            : fillValue(tcell.value, (name) => resolveMarker(name, ctx));
          const style = clone(tcell.style) as Partial<ExcelJS.Style>;
          if (numFmt) style.numFmt = numFmt;
          if (pending) style.fill = PENDING_FILL;
          const ocell = orow.getCell(target + shift);
          ocell.style = style;
          if (pending) noteCells.push(ocell);
          if (!isSlave) ocell.value = below && k > 0 ? null : value;
        });
      }
    }

    const noteCell = noteCells.sort((a, b) => Number(a.col) - Number(b.col))[0];
    if (noteCell && spec.data?.note) noteCell.note = spec.data.note;

    if (absent && pointLeft !== null && pointRight !== null && pointRight >= pointLeft) {
      const cell = orow.getCell(pointLeft);
      cell.value = options.absentText;
      cell.alignment = { ...cell.alignment, horizontal: "center" };
      cell.numFmt = "General";
      absentSpans.push({ top: rowNumber, bottom: rowNumber, left: pointLeft, right: pointRight, priority: 2 });
    }
  });

  // Merges: the template's, repeated with their rows, then the two kinds that depend on the data.
  const rects: RectPlan[] = [...absentSpans];
  for (const m of analysis.merges) {
    const columns: [number, number][] =
      critCol !== null &&
      m.left === critCol &&
      m.right === critCol &&
      !range(m.top, m.bottom).some((t) => signatureRows.has(t))
        ? range(critCol, critCol + n - 1).map((c) => [c, c])
        : [[colStart(m.left), colEnd(m.right)]];
    const first = segOf.get(m.top);
    if (
      horizontal &&
      layout &&
      first !== undefined &&
      segments[first]!.role === "block" &&
      range(m.top, m.bottom).every((t) => segOf.get(t) === first)
    ) {
      const [left, right] = columns[0]!;
      const inBlock = m.left >= layout.left && m.right <= layout.right;
      // A merge beside the name cell where the next jurors go would hide them: the jurors win.
      if (!inBlock && left <= blockLeft + perRow * blockWidth - 1 && right >= blockLeft) continue;
      const reps = inBlock ? segments[first]!.reps : 1;
      for (let rep = 0; rep < reps; rep++) {
        const top = occ.get(`${m.top}:${rep}`)!;
        const bottom = occ.get(`${m.bottom}:${rep}`)!;
        const slots = outRows[top - 1]!.slots?.length ?? 1;
        for (let slot = 0; slot < (inBlock ? slots : 1); slot++) {
          const shift = slot * blockWidth;
          rects.push({ top, bottom, left: left + shift, right: right + shift, priority: 1 });
        }
      }
      continue;
    }
    const sameSegment = first !== undefined && range(m.top, m.bottom).every((t) => segOf.get(t) === first);
    const rowSpans: [number, number][] = [];
    if (sameSegment) {
      for (let rep = 0; rep < segments[first]!.reps; rep++) {
        rowSpans.push([occ.get(`${m.top}:${rep}`)!, occ.get(`${m.bottom}:${rep}`)!]);
      }
    } else {
      rowSpans.push([mapRowTop(m.top), mapRowBottom(m.bottom)]);
    }
    for (const [top, bottom] of rowSpans) {
      for (const [left, right] of columns) rects.push({ top, bottom, left, right, priority: 1 });
    }
  }

  // Equal places are one merged cell in the place column.
  let runStart = 0;
  for (let i = 1; i <= dataRows.length; i++) {
    const place = dataRows[runStart]?.place ?? null;
    if (i < dataRows.length && place !== null && dataRows[i]!.place === place) continue;
    if (place !== null && i - runStart >= 2) {
      for (const tc of analysis.placeCols) {
        const horizontal = analysis.merges.find(
          (m) => m.top <= sampleRow && sampleRow <= m.bottom && m.left <= tc && tc <= m.right,
        );
        rects.push({
          top: dataOutRows[runStart]!,
          bottom: dataOutRows[i - 1]!,
          left: horizontal ? colStart(horizontal.left) : colStart(tc),
          right: horizontal ? colEnd(horizontal.right) : colEnd(tc),
          priority: 2,
        });
      }
    }
    runStart = i;
  }

  const occupied = new Set<string>();
  for (const rect of rects.sort((a, b) => b.priority - a.priority)) {
    if (rect.bottom < rect.top || rect.right < rect.left) continue;
    if (rect.bottom === rect.top && rect.right === rect.left) continue;
    const cells: string[] = [];
    for (let r = rect.top; r <= rect.bottom; r++) {
      for (let c = rect.left; c <= rect.right; c++) cells.push(`${r},${c}`);
    }
    if (cells.some((key) => occupied.has(key))) continue;
    for (const key of cells) occupied.add(key);
    ws.mergeCellsWithoutStyle(rect.top, rect.left, rect.bottom, rect.right);
  }

  // Pictures anchored to cells move with the rows and columns around them.
  for (const image of tws.getImages()) {
    const id = outImageId(Number(image.imageId));
    if (id === null) continue;
    const r = image.range as unknown as {
      tl: { nativeCol: number; nativeColOff: number; nativeRow: number; nativeRowOff: number };
      br?: { nativeCol: number; nativeColOff: number; nativeRow: number; nativeRowOff: number };
      ext?: { width: number; height: number };
      editAs?: string;
      hyperlinks?: unknown;
    };
    const tlRow = mapRowTop(r.tl.nativeRow + 1) - 1;
    const tlCol = colStart(r.tl.nativeCol + 1) - 1;
    ws.addImage(id, {
      tl: { nativeCol: tlCol, nativeColOff: r.tl.nativeColOff, nativeRow: tlRow, nativeRowOff: r.tl.nativeRowOff },
      br: r.br && {
        nativeCol: Math.max(colEnd(r.br.nativeCol + 1) - 1, tlCol),
        nativeColOff: r.br.nativeColOff,
        nativeRow: Math.max(mapRowBottom(r.br.nativeRow + 1) - 1, tlRow),
        nativeRowOff: r.br.nativeRowOff,
      },
      ext: r.ext,
      editAs: r.editAs,
      hyperlinks: r.hyperlinks,
    } as never);
  }
}
