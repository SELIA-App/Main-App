import type { ParticipantRowDto } from "@/core/entities/participant-list";
import {
  PARTICIPANT_COLUMNS,
  type ColumnType,
  type ColumnValue,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "./participantColumns.ts";

/**
 * The expanded participant table's ordering: criteria in priority order, on
 * any available field. Empty values come last in either direction; rows equal
 * on every criterion keep the participant list's order.
 */

export interface SortCriterion {
  /** A column id. */
  id: string;
  desc: boolean;
}

/** How each type reads its directions, ascending first. */
export const DIRECTION_LABELS: Record<ColumnType, readonly [string, string]> = {
  text: ["А → Я", "Я → А"],
  choice: ["по реда на стойностите", "в обратен ред"],
  number: ["1 → 9", "9 → 1"],
  date: ["най-ранните първо", "най-късните първо"],
  dateTime: ["най-ранните първо", "най-късните първо"],
  boolean: ["„Не“ първо", "„Да“ първо"],
};

export const collator = new Intl.Collator("bg", { numeric: true, sensitivity: "base" });

const isEmpty = (value: ColumnValue) => value === null || (typeof value === "string" && value.trim() === "");

/**
 * Ascending order of two non-empty values: text alphabetically (numbers within
 * it by value), choices in the order their values are listed, numbers and
 * dates by magnitude, „Не“ before „Да“.
 */
export function compareColumnValues(column: ParticipantColumn, a: ColumnValue, b: ColumnValue): number {
  const ranked = column.rank ? column.rank(a) - column.rank(b) : 0;
  if (ranked) return ranked;
  switch (column.type) {
    case "number":
      return Number(a) - Number(b);
    case "date":
    case "dateTime":
      return Date.parse(String(a)) - Date.parse(String(b));
    case "boolean":
      return Number(a) - Number(b);
    case "choice": {
      const order = Object.keys(column.options ?? {});
      const rank = (value: ColumnValue) => {
        const at = order.indexOf(String(value));
        return at < 0 ? order.length : at;
      };
      return rank(a) - rank(b) ||
        collator.compare(column.options?.[String(a)] ?? String(a), column.options?.[String(b)] ?? String(b));
    }
    default:
      return collator.compare(String(a), String(b));
  }
}

export function sortParticipantRows(
  rows: readonly ParticipantRowDto[],
  sorting: readonly SortCriterion[],
  available: readonly ParticipantColumn[],
  context: ParticipantColumnContext,
): ParticipantRowDto[] {
  const byId = new Map(available.map((column) => [column.id, column]));
  const criteria = sorting.flatMap((criterion) => {
    const column = byId.get(criterion.id);
    return column ? [{ column, desc: criterion.desc }] : [];
  });
  if (!criteria.length) return [...rows];
  const keyed = rows.map((row, index) => ({
    row,
    index,
    values: criteria.map(({ column }) => column.value(row, context)),
  }));
  keyed.sort((a, b) => {
    for (const [at, { column, desc }] of criteria.entries()) {
      const left = a.values[at]!;
      const right = b.values[at]!;
      const leftEmpty = isEmpty(left);
      const rightEmpty = isEmpty(right);
      if (leftEmpty || rightEmpty) {
        if (leftEmpty && rightEmpty) continue;
        return leftEmpty ? 1 : -1;
      }
      const order = compareColumnValues(column, left, right);
      if (order) return desc ? -order : order;
    }
    return a.index - b.index;
  });
  return keyed.map(({ row }) => row);
}

/**
 * A column header press: ascending, then descending, then not sorted by it.
 * A column not yet sorted replaces the ordering, or with `add` joins it as the
 * lowest priority.
 */
export function toggleSort(sorting: readonly SortCriterion[], id: string, add = false): SortCriterion[] {
  const current = sorting.find((criterion) => criterion.id === id);
  if (!current) return add ? [...sorting, { id, desc: false }] : [{ id, desc: false }];
  if (!current.desc) return sorting.map((criterion) => (criterion.id === id ? { id, desc: true } : criterion));
  return sorting.filter((criterion) => criterion.id !== id);
}

export interface ReadSorting {
  sorting: SortCriterion[];
  /** Labels of known fields outside the viewer's field groups. */
  unavailable: string[];
  /** Ids of fields no version of the table knows. */
  unknown: string[];
  invalid: boolean;
}

/** The part of a saved ordering that applies to a viewer offered `available` columns. */
export function readSorting(raw: unknown, available: readonly ParticipantColumn[]): ReadSorting {
  const ids = new Set(available.map((column) => column.id));
  const result: ReadSorting = { sorting: [], unavailable: [], unknown: [], invalid: !Array.isArray(raw) };
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (typeof entry !== "object" || entry === null || typeof entry.id !== "string" ||
      (entry.desc !== undefined && typeof entry.desc !== "boolean")) {
      result.invalid = true;
      continue;
    }
    if (result.sorting.some((criterion) => criterion.id === entry.id)) continue;
    if (ids.has(entry.id)) {
      result.sorting.push({ id: entry.id, desc: entry.desc === true });
      continue;
    }
    const known = PARTICIPANT_COLUMNS.find((column) => column.id === entry.id);
    if (known) result.unavailable.push(known.label);
    else result.unknown.push(entry.id);
  }
  return result;
}

/** The ordering as the URL keeps it: ascending is implied. */
export function sortingConfig(sorting: readonly SortCriterion[]): { id: string; desc?: true }[] {
  return sorting.map(({ id, desc }) => (desc ? { id, desc: true } : { id }));
}
