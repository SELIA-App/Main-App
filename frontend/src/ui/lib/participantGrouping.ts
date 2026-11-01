import type { ParticipantRowDto } from "@/core/entities/participant-list";
import {
  PARTICIPANT_COLUMNS,
  formatColumnValue,
  type ColumnValue,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "./participantColumns.ts";
import {
  collator,
  compareColumnValues,
  type SortCriterion,
} from "./participantSorting.ts";

/**
 * Table grouping in the expanded participant table: the listed participants
 * arranged under shared field values for inspection. Presentation only; it
 * never creates or changes Participant groups or Travel groups.
 */

export const MAX_GROUPING_LEVELS = 3;

/** The values of a group and its parent groups, outermost first; `null` is the empty value. */
export type GroupPath = (string | number | boolean | null)[];

export const groupKey = (path: GroupPath) => JSON.stringify(path);

/** Groups of a level ordered by participant count instead of value: `desc` largest first. */
export type GroupOrder = "asc" | "desc";

export const GROUP_ORDER_LABELS: Record<GroupOrder, string> = {
  desc: "по брой, най-многото първо",
  asc: "по брой, най-малкто първо",
};

/** A participant count and, per summable column, how many participants have „Да“. */
export interface GroupSummary {
  count: number;
  sums: Record<string, number>;
}

export interface ParticipantTableGroup extends GroupSummary {
  path: GroupPath;
  column: ParticipantColumn;
  value: ColumnValue;
  /** The value as its heading names it; `null` for the empty value. */
  label: string | null;
  /** 0 for the outermost level. */
  depth: number;
  /** Its participants in table order, inner groups included. */
  rows: ParticipantRowDto[];
  children: ParticipantTableGroup[];
}

export type DisplayLine =
  | {
      kind: "group";
      /** The group whose rows or inner groups follow. */
      group: ParticipantTableGroup;
      /**
       * The groups the heading names, outermost first and ending with `group`:
       * a group whose only inner group is the next level shares its heading.
       */
      chain: ParticipantTableGroup[];
      collapsed: boolean;
    }
  | { kind: "row"; row: ParticipantRowDto; depth: number };

const isEmpty = (value: ColumnValue) =>
  value === null || (typeof value === "string" && value.trim() === "");
const groupValue = (value: ColumnValue): GroupPath[number] =>
  isEmpty(value) ? null : value;

export function summarize(
  rows: readonly ParticipantRowDto[],
  available: readonly ParticipantColumn[],
  context: ParticipantColumnContext,
): GroupSummary {
  const sums = Object.fromEntries(
    available
      .filter((column) => column.summable)
      .map((column) => [
        column.id,
        rows.filter((row) => column.value(row, context) === true).length,
      ]),
  );
  return { count: rows.length, sums };
}

/**
 * Groups `rows`, already in table order, by `grouping` level by level. Groups
 * follow their participant count where `groupOrder` asks for it, otherwise
 * (and among equal counts) their values in the grouping field's sort direction
 * (ascending unless the sorting orders that field); the empty value comes last
 * and rows keep their order.
 */
export function groupParticipantRows(
  rows: readonly ParticipantRowDto[],
  {
    grouping,
    groupOrder = {},
    sorting,
    available,
    context,
  }: {
    grouping: readonly string[];
    groupOrder?: Readonly<Record<string, GroupOrder>>;
    sorting: readonly SortCriterion[];
    available: readonly ParticipantColumn[];
    context: ParticipantColumnContext;
  },
): ParticipantTableGroup[] {
  const byId = new Map(available.map((column) => [column.id, column]));
  const columns = grouping.flatMap((id) => byId.get(id) ?? []);

  const build = (
    members: readonly ParticipantRowDto[],
    level: number,
    parent: GroupPath,
  ): ParticipantTableGroup[] => {
    const column = columns[level];
    if (!column) return [];
    type Bucket = {
      value: GroupPath[number];
      shown: ColumnValue;
      label: string | null;
      rows: ParticipantRowDto[];
    };
    const buckets = new Map<string, Bucket>();
    for (const row of members) {
      const shown = groupValue(column.value(row, context));
      const by =
        column.groupBy && shown !== null ? column.groupBy(row, context) : null;
      const value = by?.key ?? shown;
      const key = JSON.stringify(value);
      const label =
        by?.label ?? (shown === null ? null : formatColumnValue(column, shown));
      const bucket =
        buckets.get(key) ??
        buckets.set(key, { value, shown, label, rows: [] }).get(key)!;
      bucket.rows.push(row);
    }
    const desc =
      sorting.find((criterion) => criterion.id === column.id)?.desc ?? false;
    const byCount = groupOrder[column.id];
    return [...buckets.values()]
      .sort((a, b) => {
        if (a.value === null || b.value === null)
          return a.value === null ? (b.value === null ? 0 : 1) : -1;
        const count = !byCount
          ? 0
          : byCount === "desc"
            ? b.rows.length - a.rows.length
            : a.rows.length - b.rows.length;
        const order =
          compareColumnValues(column, a.shown, b.shown) ||
          collator.compare(a.label ?? "", b.label ?? "");
        return count || (desc ? -order : order);
      })
      .map(({ value, label, rows: groupRows }) => {
        const path = [...parent, value];
        return {
          ...summarize(groupRows, available, context),
          path,
          column,
          value,
          label,
          depth: level,
          rows: groupRows,
          children: build(groupRows, level + 1, path),
        };
      });
  };
  return build(rows, 0, []);
}

/**
 * The lines the table shows: group headings, and the rows of groups that are
 * not collapsed. A group holding a single inner group shares one heading with
 * it; that heading is collapsed when any group it names is.
 */
export function displayLines(
  rows: readonly ParticipantRowDto[],
  groups: readonly ParticipantTableGroup[],
  collapsed: readonly GroupPath[],
): DisplayLine[] {
  if (!groups.length)
    return rows.map((row) => ({ kind: "row", row, depth: 0 }));
  const closed = new Set(collapsed.map(groupKey));
  const lines: DisplayLine[] = [];
  const visit = (
    group: ParticipantTableGroup,
    outer: ParticipantTableGroup[] = [],
  ) => {
    const [only, ...more] = group.children;
    if (only && !more.length) return visit(only, [...outer, group]);
    const chain = [...outer, group];
    const isCollapsed = chain.some((member) =>
      closed.has(groupKey(member.path)),
    );
    lines.push({ kind: "group", group, chain, collapsed: isCollapsed });
    if (isCollapsed) return;
    if (group.children.length) group.children.forEach((child) => visit(child));
    else
      for (const row of group.rows)
        lines.push({ kind: "row", row, depth: chain[0]!.depth + 1 });
  };
  groups.forEach((group) => visit(group));
  return lines;
}

/**
 * The group headings kept under the table header while scrolling, outermost
 * first: in each slot, the last heading that starts at the next level and has
 * reached the slot, within the heading pinned above it. `starts` are the lines'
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
  for (let level = 0; ; ) {
    const slot = offset + pinned.length * headingHeight;
    let found = -1;
    for (
      let index = (pinned.at(-1) ?? -1) + 1;
      index < lines.length && starts[index]! < slot;
      index++
    ) {
      const line = lines[index]!;
      if (line.kind !== "group") continue;
      const depth = headingDepth(line);
      if (depth < level) break;
      if (depth === level) found = index;
    }
    const line = lines[found];
    if (line?.kind !== "group") return pinned;
    pinned.push(found);
    level = line.group.depth + 1;
  }
}

/**
 * How far each pinned heading is pushed up, in px (zero or less): the next
 * heading that takes its slot, or one above it, pushes it out as it arrives,
 * and a heading moves with the ones it is pinned under.
 */
export function pinnedPushes(
  lines: readonly DisplayLine[],
  starts: readonly number[],
  offset: number,
  headingHeight: number,
  pinned: readonly number[],
): number[] {
  let push = 0;
  return pinned.map((index, slot) => {
    const level = headingDepth(
      lines[index] as Extract<DisplayLine, { kind: "group" }>,
    );
    let next = index + 1;
    while (next < lines.length) {
      const line = lines[next]!;
      if (line.kind === "group" && headingDepth(line) <= level) break;
      next++;
    }
    const end = starts[next] ?? Infinity;
    push = Math.min(push, end - (offset + (slot + 1) * headingHeight));
    return push;
  });
}

/** A group's heading text, e.g. `Училище: СМГ, София`. */
export function groupLabel(group: ParticipantTableGroup): string {
  return `${group.column.label}: ${group.label ?? "не е попълнено"}`;
}

/**
 * A heading's text: each group it names, outermost first. An inner group with
 * no value adds nothing (own transport has no transport answers to name).
 */
export function headingLabel(
  line: Extract<DisplayLine, { kind: "group" }>,
): string {
  const [outer, ...inner] = line.chain;
  return [outer!, ...inner.filter((group) => group.value !== null)]
    .map(groupLabel)
    .join(" · ");
}

/** The level of a heading's outermost group; 0 for the outermost level. */
export const headingDepth = (line: Extract<DisplayLine, { kind: "group" }>) =>
  line.chain[0]!.depth;

/** Expands a collapsed heading, every group it names; collapses an expanded one. */
export function toggleHeading(
  collapsed: readonly GroupPath[],
  line: Extract<DisplayLine, { kind: "group" }>,
): GroupPath[] {
  if (!line.collapsed) return [...collapsed, line.group.path];
  const keys = new Set(line.chain.map((group) => groupKey(group.path)));
  return collapsed.filter((path) => !keys.has(groupKey(path)));
}

export const participantCount = (count: number) =>
  `${count} ${count === 1 ? "участник" : "участници"}`;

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
export function readGrouping(
  raw: unknown,
  available: readonly ParticipantColumn[],
): ReadGrouping {
  const byId = new Map(available.map((column) => [column.id, column]));
  const result: ReadGrouping = {
    grouping: [],
    unavailable: [],
    unknown: [],
    invalid: !Array.isArray(raw),
  };
  for (const id of Array.isArray(raw) ? raw : []) {
    if (typeof id !== "string" || result.grouping.includes(id)) {
      result.invalid = true;
      continue;
    }
    const column = byId.get(id);
    if (column) {
      if (column.groupable && result.grouping.length < MAX_GROUPING_LEVELS)
        result.grouping.push(id);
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
  value === null ||
  typeof value === "string" ||
  typeof value === "boolean" ||
  (typeof value === "number" && Number.isFinite(value));

/** The saved count orders that apply to `grouping`; `invalid` when some do not. */
export function readGroupOrder(
  raw: unknown,
  grouping: readonly string[],
): { groupOrder: Record<string, GroupOrder>; invalid: boolean } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return { groupOrder: {}, invalid: true };
  const groupOrder: Record<string, GroupOrder> = {};
  let invalid = false;
  for (const [id, order] of Object.entries(raw)) {
    if ((order === "asc" || order === "desc") && grouping.includes(id))
      groupOrder[id] = order;
    else invalid = true;
  }
  return { groupOrder, invalid };
}

/** The saved collapsed groups that can refer to groups `levels` deep; `invalid` when some cannot. */
export function readCollapsed(
  raw: unknown,
  levels: number,
): { collapsed: GroupPath[]; invalid: boolean } {
  if (!Array.isArray(raw)) return { collapsed: [], invalid: true };
  const valid = raw.filter(
    (path): path is GroupPath =>
      Array.isArray(path) &&
      path.length >= 1 &&
      path.length <= levels &&
      path.every(isGroupValue),
  );
  const unique = [
    ...new Map(valid.map((path) => [groupKey(path), path])).values(),
  ];
  return { collapsed: unique, invalid: valid.length !== raw.length };
}

/** Collapses an expanded group or expands a collapsed one. */
export function toggleCollapsed(
  collapsed: readonly GroupPath[],
  path: GroupPath,
): GroupPath[] {
  const key = groupKey(path);
  return collapsed.some((other) => groupKey(other) === key)
    ? collapsed.filter((other) => groupKey(other) !== key)
    : [...collapsed, path];
}
