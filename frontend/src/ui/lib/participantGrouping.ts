import type { ParticipantRowDto } from "@/core/entities/participant-list";
import {
  PARTICIPANT_COLUMNS,
  formatColumnValue,
  type ColumnValue,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "./participantColumns.ts";
import { compareColumnValues, type SortCriterion } from "./participantSorting.ts";

/**
 * Table grouping in the expanded participant table: the listed participants
 * arranged under shared field values for inspection. Presentation only; it
 * never creates or changes Participant groups or Travel groups.
 */

export const MAX_GROUPING_LEVELS = 3;

/** The values of a group and its parent groups, outermost first; `null` is the empty value. */
export type GroupPath = (string | number | boolean | null)[];

export const groupKey = (path: GroupPath) => JSON.stringify(path);

/** A participant count and, per summable column, how many participants have „Да“. */
export interface GroupSummary {
  count: number;
  sums: Record<string, number>;
}

export interface ParticipantTableGroup extends GroupSummary {
  path: GroupPath;
  column: ParticipantColumn;
  value: ColumnValue;
  /** 0 for the outermost level. */
  depth: number;
  /** Its participants in table order, inner groups included. */
  rows: ParticipantRowDto[];
  children: ParticipantTableGroup[];
}

export type DisplayLine =
  | { kind: "group"; group: ParticipantTableGroup; collapsed: boolean }
  | { kind: "row"; row: ParticipantRowDto; depth: number };

const isEmpty = (value: ColumnValue) => value === null || (typeof value === "string" && value.trim() === "");
const groupValue = (value: ColumnValue): GroupPath[number] => (isEmpty(value) ? null : value);

export function summarize(
  rows: readonly ParticipantRowDto[],
  available: readonly ParticipantColumn[],
  context: ParticipantColumnContext,
): GroupSummary {
  const sums = Object.fromEntries(
    available
      .filter((column) => column.summable)
      .map((column) => [column.id, rows.filter((row) => column.value(row, context) === true).length]),
  );
  return { count: rows.length, sums };
}

/**
 * Groups `rows`, already in table order, by `grouping` level by level. Groups
 * follow their values in the grouping field's sort direction (ascending unless
 * the sorting orders that field), the empty value last; rows keep their order.
 */
export function groupParticipantRows(
  rows: readonly ParticipantRowDto[],
  {
    grouping,
    sorting,
    available,
    context,
  }: {
    grouping: readonly string[];
    sorting: readonly SortCriterion[];
    available: readonly ParticipantColumn[];
    context: ParticipantColumnContext;
  },
): ParticipantTableGroup[] {
  const byId = new Map(available.map((column) => [column.id, column]));
  const columns = grouping.flatMap((id) => byId.get(id) ?? []);

  const build = (members: readonly ParticipantRowDto[], level: number, parent: GroupPath): ParticipantTableGroup[] => {
    const column = columns[level];
    if (!column) return [];
    const buckets = new Map<string, { value: GroupPath[number]; rows: ParticipantRowDto[] }>();
    for (const row of members) {
      const value = groupValue(column.value(row, context));
      const key = JSON.stringify(value);
      const bucket = buckets.get(key) ?? buckets.set(key, { value, rows: [] }).get(key)!;
      bucket.rows.push(row);
    }
    const desc = sorting.find((criterion) => criterion.id === column.id)?.desc ?? false;
    return [...buckets.values()]
      .sort((a, b) => {
        if (a.value === null || b.value === null) return a.value === null ? (b.value === null ? 0 : 1) : -1;
        const order = compareColumnValues(column, a.value, b.value);
        return desc ? -order : order;
      })
      .map(({ value, rows: groupRows }) => {
        const path = [...parent, value];
        return {
          ...summarize(groupRows, available, context),
          path,
          column,
          value,
          depth: level,
          rows: groupRows,
          children: build(groupRows, level + 1, path),
        };
      });
  };
  return build(rows, 0, []);
}

/** The lines the table shows: group headings, and the rows of groups that are not collapsed. */
export function displayLines(
  rows: readonly ParticipantRowDto[],
  groups: readonly ParticipantTableGroup[],
  collapsed: readonly GroupPath[],
): DisplayLine[] {
  if (!groups.length) return rows.map((row) => ({ kind: "row", row, depth: 0 }));
  const closed = new Set(collapsed.map(groupKey));
  const lines: DisplayLine[] = [];
  const visit = (group: ParticipantTableGroup) => {
    const isCollapsed = closed.has(groupKey(group.path));
    lines.push({ kind: "group", group, collapsed: isCollapsed });
    if (isCollapsed) return;
    if (group.children.length) group.children.forEach(visit);
    else for (const row of group.rows) lines.push({ kind: "row", row, depth: group.depth + 1 });
  };
  groups.forEach(visit);
  return lines;
}

/**
 * The group headings kept under the table header while scrolling, outermost
 * first: in each level's slot, the last heading of that level that has
 * reached the slot, within the group pinned above it. `starts` are the lines'
 * top offsets in px, `offset` the scroll position, and each pinned heading is
 * `headingHeight` tall.
 */
export function pinnedGroupLines(
  lines: readonly DisplayLine[],
  starts: readonly number[],
  offset: number,
  headingHeight: number,
): number[] {
  const pinned: number[] = [];
  for (let depth = 0; ; depth++) {
    const slot = offset + depth * headingHeight;
    const parent = pinned.at(-1) ?? -1;
    let found = -1;
    for (let index = parent + 1; index < lines.length && starts[index]! < slot; index++) {
      const line = lines[index]!;
      if (line.kind !== "group") continue;
      if (line.group.depth < depth) break;
      if (line.group.depth === depth) found = index;
    }
    if (found < 0) return pinned;
    pinned.push(found);
  }
}

/** A group's heading text, e.g. `Училище: СМГ`. */
export function groupLabel(group: ParticipantTableGroup): string {
  return `${group.column.label}: ${group.value === null ? "не е попълнено" : formatColumnValue(group.column, group.value)}`;
}

export const participantCount = (count: number) => `${count} ${count === 1 ? "участник" : "участници"}`;

export interface ReadGrouping {
  grouping: string[];
  /** Labels of known fields outside the viewer's field groups. */
  unavailable: string[];
  /** Ids of fields no version of the table knows. */
  unknown: string[];
  /** Malformed, repeated, not groupable or beyond the level limit. */
  invalid: boolean;
}

/** The part of a saved grouping that applies to a viewer offered `available` columns. */
export function readGrouping(raw: unknown, available: readonly ParticipantColumn[]): ReadGrouping {
  const byId = new Map(available.map((column) => [column.id, column]));
  const result: ReadGrouping = { grouping: [], unavailable: [], unknown: [], invalid: !Array.isArray(raw) };
  for (const id of Array.isArray(raw) ? raw : []) {
    if (typeof id !== "string" || result.grouping.includes(id)) {
      result.invalid = true;
      continue;
    }
    const column = byId.get(id);
    if (column) {
      if (column.groupable && result.grouping.length < MAX_GROUPING_LEVELS) result.grouping.push(id);
      else result.invalid = true;
      continue;
    }
    const known = PARTICIPANT_COLUMNS.find((candidate) => candidate.id === id);
    if (known) result.unavailable.push(known.label);
    else result.unknown.push(id);
  }
  return result;
}

const isGroupValue = (value: unknown) =>
  value === null || typeof value === "string" || typeof value === "boolean" ||
  (typeof value === "number" && Number.isFinite(value));

/** The saved collapsed groups that can refer to groups `levels` deep; `invalid` when some cannot. */
export function readCollapsed(raw: unknown, levels: number): { collapsed: GroupPath[]; invalid: boolean } {
  if (!Array.isArray(raw)) return { collapsed: [], invalid: true };
  const valid = raw.filter((path): path is GroupPath =>
    Array.isArray(path) && path.length >= 1 && path.length <= levels && path.every(isGroupValue));
  const unique = [...new Map(valid.map((path) => [groupKey(path), path])).values()];
  return { collapsed: unique, invalid: valid.length !== raw.length };
}

/** Collapses an expanded group or expands a collapsed one. */
export function toggleCollapsed(collapsed: readonly GroupPath[], path: GroupPath): GroupPath[] {
  const key = groupKey(path);
  return collapsed.some((other) => groupKey(other) === key)
    ? collapsed.filter((other) => groupKey(other) !== key)
    : [...collapsed, path];
}
