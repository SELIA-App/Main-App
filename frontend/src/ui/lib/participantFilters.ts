import type { ParticipantRowDto } from "@/core/entities/participant-list";
import { formatSofiaDate, sofiaDayKey } from "../../lib/datetime.ts";
import {
  COLUMN_OPERATORS,
  PARTICIPANT_COLUMNS,
  cellAside,
  cellLines,
  type ColumnValue,
  type FilterOperator,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "./participantColumns.ts";
import { normalizeSearchText } from "./searchText.ts";

/**
 * The expanded participant table's search and filters. Filters form one
 * expression of nested AND/OR groups whose conditions may target any available
 * field, shown or not; the search covers the shown columns as displayed.
 */

/** Inclusive bounds: numbers for number fields, `yyyy-MM-dd` days for dates. */
export interface FilterRange {
  from?: number | string;
  to?: number | string;
}

export type FilterValue = string | number | string[] | FilterRange;

export interface FilterCondition {
  /** A column id. */
  field: string;
  op: FilterOperator;
  value?: FilterValue;
}

export interface FilterGroup {
  join: "and" | "or";
  items: FilterNode[];
}

export type FilterNode = FilterCondition | FilterGroup;

/** Levels of groups, the outermost included. */
export const MAX_FILTER_DEPTH = 3;
export const MAX_SEARCH_LENGTH = 200;

export const emptyFilter = (): FilterGroup => ({ join: "and", items: [] });

export const isFilterGroup = (node: FilterNode): node is FilterGroup => "items" in node;

export const OPERATOR_LABELS: Record<FilterOperator, string> = {
  contains: "съдържа",
  equals: "е",
  anyOf: "е някое от",
  between: "е в границите",
  empty: "не е попълнено",
  notEmpty: "е попълнено",
  isTrue: "е „Да“",
  isFalse: "е „Не“",
};

export const JOIN_LABELS: Record<FilterGroup["join"], string> = { and: "и", or: "или" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The operator's first value for a fresh condition on `column`. */
export function defaultCondition(column: ParticipantColumn): FilterCondition {
  const op = COLUMN_OPERATORS[column.type][0]!;
  return { field: column.id, op, ...(op === "anyOf" ? { value: [] } : {}) };
}

function boundIsValid(column: ParticipantColumn, bound: unknown): boolean {
  if (bound === undefined) return true;
  return column.type === "number"
    ? typeof bound === "number" && Number.isFinite(bound)
    : typeof bound === "string" && DAY.test(bound);
}

/** Whether `value` is a complete value of `op` on `column`; incomplete conditions are not applied. */
function valueIsValid(column: ParticipantColumn, op: FilterOperator, value: unknown): boolean {
  switch (op) {
    case "contains":
      return typeof value === "string" && value.trim() !== "";
    case "equals":
      return column.type === "number"
        ? typeof value === "number" && Number.isFinite(value)
        : typeof value === "string" && value.trim() !== "";
    case "anyOf":
      return Array.isArray(value) && value.length > 0 &&
        value.every((option) => typeof option === "string" && column.options?.[option] !== undefined);
    case "between":
      return isRecord(value) && (value.from !== undefined || value.to !== undefined) &&
        Object.keys(value).every((key) => key === "from" || key === "to") &&
        boundIsValid(column, value.from) && boundIsValid(column, value.to);
    default:
      return value === undefined;
  }
}

export function isCompleteCondition(condition: FilterCondition, column: ParticipantColumn | undefined): boolean {
  return Boolean(column) && COLUMN_OPERATORS[column!.type].includes(condition.op) &&
    valueIsValid(column!, condition.op, condition.value);
}

/** A one-click condition offered above the filter editor. */
export interface QuickFilter {
  id: string;
  label: string;
  condition: FilterCondition;
}

export const QUICK_FILTERS: readonly QuickFilter[] = [
  { id: "arrived", label: "Дошли на място", condition: { field: "arrived", op: "isTrue" } },
];

/** The quick filters whose field the viewer may filter by. */
export function availableQuickFilters(available: readonly ParticipantColumn[]): QuickFilter[] {
  return QUICK_FILTERS.filter((quick) => available.some((column) => column.id === quick.condition.field));
}

const sameCondition = (node: FilterNode, condition: FilterCondition) =>
  !isFilterGroup(node) && JSON.stringify(node) === JSON.stringify(condition);

/** Whether `group` requires the quick filter's condition, as toggling it on leaves it. */
export function hasQuickFilter(group: FilterGroup, quick: QuickFilter): boolean {
  return group.join === "and" && group.items.some((item) => sameCondition(item, quick.condition));
}

/**
 * Adds the quick filter's condition beside the others, or removes it. Under an
 * OR group the existing conditions move into a group of their own, so the
 * quick filter narrows them rather than widening them.
 */
export function toggleQuickFilter(group: FilterGroup, quick: QuickFilter): FilterGroup {
  if (hasQuickFilter(group, quick)) {
    return { ...group, items: group.items.filter((item) => !sameCondition(item, quick.condition)) };
  }
  const kept = group.join === "and" ? group.items : group.items.length ? [group] : [];
  return { join: "and", items: [...kept, { ...quick.condition }] };
}

/** Drops incomplete conditions and groups left empty; what the URL keeps of an edited filter. */
export function pruneFilter(group: FilterGroup, available: readonly ParticipantColumn[]): FilterGroup {
  const byId = new Map(available.map((column) => [column.id, column]));
  const prune = (node: FilterGroup): FilterGroup => ({
    join: node.join,
    items: node.items.flatMap((item): FilterNode[] => {
      if (!isFilterGroup(item)) return isCompleteCondition(item, byId.get(item.field)) ? [item] : [];
      const inner = prune(item);
      return inner.items.length ? [inner] : [];
    }),
  });
  return prune(group);
}

export function countConditions(group: FilterGroup): number {
  return group.items.reduce((total, item) => total + (isFilterGroup(item) ? countConditions(item) : 1), 0);
}

export interface ReadFilter {
  filter: FilterGroup;
  /** Labels of known fields outside the viewer's field groups. */
  unavailable: string[];
  /** Ids of fields no version of the table knows. */
  unknown: string[];
  /** Some part was malformed or too deeply nested. */
  invalid: boolean;
}

/** The part of a saved filter that applies to a viewer offered `available` columns. */
export function readFilter(raw: unknown, available: readonly ParticipantColumn[]): ReadFilter {
  const byId = new Map(available.map((column) => [column.id, column]));
  const unavailable = new Set<string>();
  const unknown = new Set<string>();
  let invalid = false;

  const readGroup = (node: unknown, depth: number): FilterGroup | null => {
    if (!isRecord(node) || (node.join !== "and" && node.join !== "or") || !Array.isArray(node.items) || depth > MAX_FILTER_DEPTH) {
      invalid = true;
      return null;
    }
    const items = node.items.flatMap((item): FilterNode[] => {
      if (isRecord(item) && "items" in item) {
        const inner = readGroup(item, depth + 1);
        return inner?.items.length ? [inner] : [];
      }
      if (!isRecord(item) || typeof item.field !== "string" || typeof item.op !== "string") {
        invalid = true;
        return [];
      }
      const column = byId.get(item.field);
      if (!column) {
        const known = PARTICIPANT_COLUMNS.find((candidate) => candidate.id === item.field);
        if (known) unavailable.add(known.label);
        else unknown.add(item.field);
        return [];
      }
      const condition: FilterCondition = {
        field: item.field,
        op: item.op as FilterOperator,
        ...(item.value !== undefined ? { value: item.value as FilterValue } : {}),
      };
      if (!isCompleteCondition(condition, column)) {
        invalid = true;
        return [];
      }
      return [condition];
    });
    return { join: node.join, items };
  };

  return {
    filter: readGroup(raw, 1) ?? emptyFilter(),
    unavailable: [...unavailable],
    unknown: [...unknown],
    invalid,
  };
}

const isEmptyValue = (value: ColumnValue) => value === null || (typeof value === "string" && value.trim() === "");

const dayOf = (column: ParticipantColumn, value: ColumnValue) =>
  column.type === "date" ? String(value).slice(0, 10) : sofiaDayKey(String(value));

function conditionMatches(condition: FilterCondition, column: ParticipantColumn, value: ColumnValue): boolean {
  switch (condition.op) {
    case "empty":
      return isEmptyValue(value);
    case "notEmpty":
      return !isEmptyValue(value);
    case "isTrue":
      return value === true;
    case "isFalse":
      return value === false;
  }
  if (isEmptyValue(value)) return false;
  switch (condition.op) {
    case "contains":
      return normalizeSearchText(String(value)).includes(normalizeSearchText(condition.value as string));
    case "equals":
      return column.type === "number"
        ? value === condition.value
        : normalizeSearchText(String(value)) === normalizeSearchText(condition.value as string);
    case "anyOf":
      return (condition.value as string[]).includes(String(value));
    case "between": {
      const { from, to } = condition.value as FilterRange;
      if (column.type === "number") {
        const number = Number(value);
        return (from === undefined || number >= Number(from)) && (to === undefined || number <= Number(to));
      }
      const day = dayOf(column, value);
      return (from === undefined || day >= String(from)) && (to === undefined || day <= String(to));
    }
    default:
      return false;
  }
}

/**
 * The rows that satisfy `filter` and whose shown columns, as displayed,
 * contain every word of `search`.
 */
export function filterParticipantRows(
  rows: readonly ParticipantRowDto[],
  {
    filter,
    search,
    shown,
    available,
    context,
  }: {
    filter: FilterGroup;
    search: string;
    shown: readonly ParticipantColumn[];
    available: readonly ParticipantColumn[];
    context: ParticipantColumnContext;
  },
): ParticipantRowDto[] {
  const byId = new Map(available.map((column) => [column.id, column]));
  const words = normalizeSearchText(search).split(" ").filter(Boolean);
  const matches = (row: ParticipantRowDto, group: FilterGroup): boolean => {
    const test = (item: FilterNode) => {
      if (isFilterGroup(item)) return matches(row, item);
      const column = byId.get(item.field);
      return column ? conditionMatches(item, column, column.value(row, context)) : true;
    };
    return group.join === "and" ? group.items.every(test) : group.items.length === 0 || group.items.some(test);
  };
  return rows.filter((row) => {
    if (!matches(row, filter)) return false;
    if (!words.length) return true;
    const haystack = normalizeSearchText(shown.flatMap((column) =>
      isEmptyValue(column.value(row, context)) ? [] : [cellAside(column, row, context) ?? "", ...cellLines(column, row, context)],
    ).join(" "));
    return words.every((word) => haystack.includes(word));
  });
}

function describeValue(condition: FilterCondition, column: ParticipantColumn): string {
  const { value } = condition;
  if (value === undefined) return "";
  if (Array.isArray(value)) return value.map((option) => column.options?.[option] ?? option).join(", ");
  if (isRecord(value)) {
    const bound = (side: number | string | undefined) =>
      side === undefined ? undefined : column.type === "number" ? String(side) : formatSofiaDate(String(side));
    const from = bound((value as FilterRange).from);
    const to = bound((value as FilterRange).to);
    return [from && `от ${from}`, to && `до ${to}`].filter(Boolean).join(" ");
  }
  return typeof value === "string" ? `„${value}“` : String(value);
}

/** A condition or group as a short Bulgarian phrase, e.g. `Клас е в границите от 5 до 7`. */
export function describeFilterNode(node: FilterNode, available: readonly ParticipantColumn[]): string {
  if (isFilterGroup(node)) {
    return `(${node.items.map((item) => describeFilterNode(item, available)).join(` ${JOIN_LABELS[node.join]} `)})`;
  }
  const column = available.find((candidate) => candidate.id === node.field);
  if (!column) return node.field;
  return [column.label, OPERATOR_LABELS[node.op], describeValue(node, column)].filter(Boolean).join(" ");
}
