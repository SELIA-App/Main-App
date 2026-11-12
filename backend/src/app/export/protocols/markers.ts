/**
 * Markers of a Protocol template (GLOSSARY.md): names in double braces,
 * Bulgarian, case- and whitespace-insensitive. The table is the contract with
 * organizers' files — see docs/tasks/scoring-exports.md.
 */

export type SheetKind = "public" | "overall" | "juror";

export const SHEET_NAMES: Record<SheetKind, string> = {
  public: "Публичен",
  overall: "Общ",
  juror: "Жури",
};

/**
 * - header: a fact about the sheet (category, age group)
 * - jurorName: the juror's name
 * - criterionHeader: name / max points of the criterion, above its column
 * - criterionPoints: the points of the criterion, in the participant row
 * - participant: a fact about the participant, in the participant row
 * - total: a sum, in the participant row
 */
export type MarkerRole =
  | "header"
  | "jurorName"
  | "criterionHeader"
  | "criterionPoints"
  | "participant"
  | "total";

export interface MarkerDef {
  role: MarkerRole;
  sheets: readonly SheetKind[];
  /** Alone in a cell it becomes a number: points (`0.00`) or an integer. */
  numeric?: "points" | "integer";
}

const ALL: readonly SheetKind[] = ["public", "overall", "juror"];
const RESULT: readonly SheetKind[] = ["public", "overall"];

export const MARKERS: Record<string, MarkerDef> = {
  "категория": { role: "header", sheets: ALL },
  "възрастова група": { role: "header", sheets: ALL },
  "име на журито": { role: "jurorName", sheets: ["juror"] },
  // „Общ“ lists every juror: plural, so the template reads as the repeated block it is.
  "имена на журитата": { role: "jurorName", sheets: ["overall"] },
  "име на критерия": { role: "criterionHeader", sheets: ALL },
  "максимални точки на критерия": { role: "criterionHeader", sheets: ALL, numeric: "points" },
  "средни точки по критерия": { role: "criterionPoints", sheets: RESULT, numeric: "points" },
  "точки на журито по критерия": { role: "criterionPoints", sheets: ["juror"], numeric: "points" },
  "място в класирането": { role: "participant", sheets: ALL, numeric: "integer" },
  "номер на участника": { role: "participant", sheets: ALL },
  "три имена": { role: "participant", sheets: ALL },
  "три имена със съкратено бащино": { role: "participant", sheets: ALL },
  "училище": { role: "participant", sheets: ALL },
  "кратко име на училището": { role: "participant", sheets: ALL },
  "населено място на училището": { role: "participant", sheets: ALL },
  "населено място на участника": { role: "participant", sheets: ALL },
  "клас": { role: "participant", sheets: ALL, numeric: "integer" },
  "група участници": { role: "participant", sheets: ALL },
  "среден сбор от журитата": { role: "total", sheets: RESULT, numeric: "points" },
  "точки от автоматичните критерии": { role: "total", sheets: RESULT, numeric: "points" },
  "общ резултат": { role: "total", sheets: RESULT, numeric: "points" },
  "резултат на журито": { role: "total", sheets: ["juror"], numeric: "points" },
};

/** The marker to use instead, when one is put on the other sheet. */
export const MARKER_INSTEAD: Partial<Record<string, Partial<Record<SheetKind, string>>>> = {
  "име на журито": { overall: "имена на журитата" },
  "имена на журитата": { juror: "име на журито" },
};

/** Markers a page header or footer may hold. */
export const HEADER_FOOTER_MARKERS = new Set(["категория", "възрастова група", "име на журито"]);

export const MARKER_PATTERN = /\{\{([^{}]*)\}\}/g;

export const normalizeMarker = (raw: string) => raw.trim().replace(/\s+/g, " ").toLowerCase();

/** Every marker in a text, normalized, in order. */
export function markersIn(text: string): string[] {
  return [...text.matchAll(MARKER_PATTERN)].map((m) => normalizeMarker(m[1] ?? ""));
}

/** The marker when the whole text is exactly one marker, else null. */
export function standaloneMarker(text: string): string | null {
  const m = /^\s*\{\{([^{}]*)\}\}\s*$/.exec(text);
  return m ? normalizeMarker(m[1] ?? "") : null;
}

export type MarkerValue = string | number | null | undefined;

/** Points in a text: two decimals with a comma, as people read them. */
export const formatPointsText = (n: number) => n.toFixed(2).replace(".", ",");

export function markerText(value: MarkerValue, numeric?: MarkerDef["numeric"]): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return numeric === "points" ? formatPointsText(value) : String(value);
  }
  return value;
}

export type Resolve = (marker: string) => MarkerValue;

/** Replaces every marker in a plain text. */
export function replaceMarkers(text: string, resolve: Resolve): string {
  return text.replace(MARKER_PATTERN, (_m, raw: string) => {
    const name = normalizeMarker(raw);
    return markerText(resolve(name), MARKERS[name]?.numeric);
  });
}

export interface RichRun {
  text: string;
  font?: unknown;
}

/**
 * Replaces markers across rich-text runs, keeping each run's formatting: the
 * replacement takes the formatting of the run the marker starts in, and the
 * rest of a marker split over several runs is dropped from them.
 */
export function replaceMarkersInRuns<T extends RichRun>(runs: T[], resolve: Resolve): T[] {
  const full = runs.map((r) => r.text).join("");
  const owner: number[] = [];
  runs.forEach((run, i) => {
    for (let k = 0; k < run.text.length; k++) owner.push(i);
  });
  const out = runs.map((r) => ({ ...r, text: "" }));
  const append = (from: number, to: number) => {
    for (let k = from; k < to; k++) out[owner[k]!]!.text += full[k];
  };
  let pos = 0;
  for (const match of full.matchAll(MARKER_PATTERN)) {
    const start = match.index ?? 0;
    append(pos, start);
    const name = normalizeMarker(match[1] ?? "");
    out[owner[start]!]!.text += markerText(resolve(name), MARKERS[name]?.numeric);
    pos = start + match[0].length;
  }
  append(pos, full.length);
  return out;
}
