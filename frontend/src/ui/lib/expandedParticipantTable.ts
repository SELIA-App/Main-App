import { getCoreRowModel, type ColumnDef, type TableOptions } from "@tanstack/react-table";
import type { ParticipantRowDto } from "@/core/entities/participant-list";
import type { FieldGroup } from "@/core/entities/participant-list";
import {
  PARTICIPANT_COLUMNS,
  availableColumns,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "./participantColumns.ts";
import {
  MAX_SEARCH_LENGTH,
  emptyFilter,
  filterParticipantRows,
  isFilterGroup,
  pruneFilter,
  readFilter,
  type FilterCondition,
  type FilterGroup,
} from "./participantFilters.ts";
import { readSorting, sortParticipantRows, sortingConfig, type SortCriterion } from "./participantSorting.ts";
import {
  readCollapsed,
  readGroupOrder,
  readGrouping,
  type GroupOrder,
  type GroupPath,
} from "./participantGrouping.ts";

/**
 * 2: cancelled registrations are left out by a status condition in `filters`
 * rather than by an `includeCancelled` switch. Version 1 links are read as
 * they were meant.
 */
export const EXPANDED_TABLE_VERSION = 2;

/**
 * The expanded participant table's configuration as the `expanded` URL
 * parameter carries it, apart from the simple table's parameters. Only
 * settings that differ from the defaults are written. It describes
 * presentation only: the rows always come from the viewer's own participant
 * list.
 */
export interface ExpandedTableConfig {
  v: typeof EXPANDED_TABLE_VERSION;
  /** Shown columns, in order. Absent: the default columns. */
  columns?: string[];
  /** Widths in px of resized columns. */
  widths?: Record<string, number>;
  /** Words to find in the shown columns. */
  search?: string;
  /**
   * The outermost filter group, when it differs from {@link activeRegistrationsFilter}
   * (an empty group when every condition was removed).
   */
  filters?: FilterGroup;
  /** Ordering criteria by priority; ascending unless `desc`. */
  sorting?: { id: string; desc?: true }[];
  /** Table grouping levels, outermost first. */
  grouping?: string[];
  /** Grouping levels whose groups follow their participant count. */
  groupOrder?: Record<string, GroupOrder>;
  /** Collapsed groups by their values, outermost first. */
  collapsed?: GroupPath[];
  /** „Оцвети различните“ is on; only while grouped. */
  highlight?: true;
  /** „Оцвети различните“ compares the adults too, not only the students. */
  studentsOnly?: false;
  /** Columns chosen for or against comparing, overriding whether they are expected to differ. */
  compared?: Record<string, boolean>;
}

/** The settings the table applies, with every default filled in. */
export interface ExpandedTableSettings {
  columns: string[];
  widths: Record<string, number>;
  search: string;
  filters: FilterGroup;
  sorting: SortCriterion[];
  grouping: string[];
  groupOrder: Record<string, GroupOrder>;
  collapsed: GroupPath[];
  highlight: boolean;
  studentsOnly: boolean;
  compared: Record<string, boolean>;
}

export interface ExpandedTableNotice {
  /** `warning`: the table cannot show the view the link describes. */
  tone: "info" | "warning";
  text: string;
}

export const DEFAULT_COLUMN_IDS = [
  "code", "shortName", "status", "roleGrade", "category", "subcategory", "school",
  "settlement", "transport", "accommodation",
] as const;

/** A ready-made view the table offers next to the default one. */
export interface ExpandedTableView {
  id: string;
  label: string;
  config: ExpandedTableConfig;
}

/** The statuses of registrations that have not been cancelled. */
const ACTIVE_STATUSES = ["confirmed", "waitlisted"];

/** Leaves the cancelled registrations out. */
const activeCondition = (): FilterCondition => ({ field: "status", op: "anyOf", value: [...ACTIVE_STATUSES] });

/** The filter the table starts with: the registrations that have not been cancelled. */
export const activeRegistrationsFilter = (): FilterGroup => ({ join: "and", items: [activeCondition()] });

/** The registrations not cancelled whose participant has arrived. */
const arrivedFilter = (): FilterGroup => ({
  join: "and",
  items: [activeCondition(), { field: "arrived", op: "isTrue" }],
});

/** Students, then the adults, each role in order and students by grade. */
const BY_ROLE_AND_GRADE = [{ id: "roleGrade" }, { id: "grade" }];

/** Printing order: by the participant's city, then school, then name. */
const BY_CITY_SCHOOL_AND_NAME = [{ id: "participantSettlement" }, { id: "school" }, { id: "shortName" }];

/**
 * Views prepared for the desks. Columns outside the viewer's field groups are
 * left out; a view grouped by a field the viewer cannot see is not offered.
 */
export const EXPANDED_TABLE_VIEWS: readonly ExpandedTableView[] = [
  {
    id: "schools",
    label: "По училища — придружители",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "name", "roleGrade", "accommodation", "transport", "companion"],
      filters: { join: "and", items: [{ field: "status", op: "anyOf", value: ["confirmed"] }] },
      grouping: ["school"],
      sorting: BY_ROLE_AND_GRADE,
    },
  },
  {
    id: "schoolsHighlighted",
    label: "По училища — придружители (оцветена)",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "name", "roleGrade", "accommodation", "transport", "companion"],
      filters: { join: "and", items: [{ field: "status", op: "anyOf", value: ["confirmed"] }] },
      grouping: ["school"],
      sorting: BY_ROLE_AND_GRADE,
      highlight: true,
    },
  },
  {
    id: "transport",
    label: "По транспорт",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "name", "roleGrade", "settlement", "transport"],
      filters: activeRegistrationsFilter(),
      grouping: ["transport", "transportOptions"],
      sorting: BY_ROLE_AND_GRADE,
    },
  },
  {
    id: "placement",
    label: "По настаняване",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "name", "roleGrade", "settlement", "accommodation"],
      filters: activeRegistrationsFilter(),
      grouping: ["placement"],
      sorting: BY_ROLE_AND_GRADE,
    },
  },
  {
    id: "badgesCertificates",
    label: "Баджове, грамоти и сертификати",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "shortName", "school", "grade", "role", "participantSettlement", "allCategories"],
      filters: activeRegistrationsFilter(),
      sorting: BY_CITY_SCHOOL_AND_NAME,
    },
  },
  {
    id: "smartTest",
    label: "Смарт тест",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "name", "grade"],
      filters: arrivedFilter(),
    },
  },
  {
    id: "timer",
    label: "Таймер",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "name", "allCategories"],
      filters: arrivedFilter(),
      sorting: [{ id: "category" }, { id: "name" }],
    },
  },
  {
    id: "registryCheck",
    label: "Проверка регистратура",
    config: {
      v: EXPANDED_TABLE_VERSION,
      columns: ["code", "name", "arrived", "arrivalStatus", "arrivedAt", "phone", "companion"],
      filters: activeRegistrationsFilter(),
      grouping: ["school"],
      sorting: [{ id: "settlement" }, { id: "role" }, { id: "name" }],
    },
  },
];

/** The fields a filter's conditions refer to. */
function filterFields(group: FilterGroup | undefined): string[] {
  return (group?.items ?? []).flatMap((item) => (isFilterGroup(item) ? filterFields(item) : [item.field]));
}

/** The prepared views a viewer offered `available` columns can open: none grouped or filtered by a field they cannot see. */
export function availableViews(available: readonly ParticipantColumn[]): ExpandedTableView[] {
  const ids = new Set(available.map((column) => column.id));
  return EXPANDED_TABLE_VIEWS.filter((view) =>
    [...(view.config.grouping ?? []), ...filterFields(view.config.filters)].every((id) => ids.has(id)));
}

/** The settings that open `view`, keeping the viewer's column widths. */
export function viewSettings(
  view: ExpandedTableView,
  settings: ExpandedTableSettings,
  available: readonly ParticipantColumn[],
  groups: readonly FieldGroup[],
): ExpandedTableSettings {
  return { ...readExpandedTable(view.config, available, groups).settings, widths: settings.widths };
}

/** The prepared view `settings` show, column widths and collapsed groups aside. */
export function currentView(
  settings: ExpandedTableSettings,
  available: readonly ParticipantColumn[],
  groups: readonly FieldGroup[],
): ExpandedTableView | undefined {
  const key = (next: ExpandedTableSettings) =>
    JSON.stringify(expandedTableConfig({ ...next, widths: {}, collapsed: [] }, available));
  const shown = key(settings);
  return availableViews(available).find((view) => key(viewSettings(view, settings, available, groups)) === shown);
}

export const MIN_COLUMN_WIDTH = 60;
export const MAX_COLUMN_WIDTH = 800;

const SETTING_KEYS = [
  "v", "columns", "widths", "search", "filters", "sorting", "grouping", "groupOrder", "collapsed",
  "highlight", "studentsOnly", "compared",
];

/** Cancelled registrations come with the `admin` field group, as the participant list grants them. */
export const canIncludeCancelled = (groups: readonly FieldGroup[]) => groups.includes("admin");

const isCancelledStatus = (status: string) => !ACTIVE_STATUSES.includes(status);

/** Whether `group` lets no cancelled registration through, judged by its status conditions alone. */
function excludesCancelled(group: FilterGroup): boolean {
  const excludes = (item: FilterGroup["items"][number]): boolean => {
    if (isFilterGroup(item)) return excludesCancelled(item);
    if (item.field !== "status") return false;
    if (item.op === "empty") return true;
    return item.op === "anyOf" && Array.isArray(item.value) && !item.value.some(isCancelledStatus);
  };
  return group.join === "and" ? group.items.some(excludes) : group.items.length > 0 && group.items.every(excludes);
}

/** Whether the table's filters may show cancelled registrations, so they have to be loaded. */
export function needsCancelledRegistrations(settings: ExpandedTableSettings, groups: readonly FieldGroup[]): boolean {
  return canIncludeCancelled(groups) && !excludesCancelled(settings.filters);
}

/** Whether the URL's filters may show cancelled registrations a viewer with `groups` may see. */
export function wantsCancelledRegistrations(param: unknown, groups: readonly FieldGroup[]): boolean {
  return needsCancelledRegistrations(readExpandedTable(param, availableColumns(groups), groups).settings, groups);
}

/** Whether the URL opens the expanded table; its value is read by {@link readExpandedTable}. */
export function expandedTableParam(value: unknown): unknown {
  return value === undefined || value === null || value === false ? undefined : value;
}

export function openExpandedTable<S extends { expanded?: unknown }>(search: S): S {
  return { ...search, expanded: search.expanded ?? { v: EXPANDED_TABLE_VERSION } };
}

export function closeExpandedTable<S extends { expanded?: unknown }>(search: S): S {
  return { ...search, expanded: undefined };
}

export function defaultSettings(available: readonly ParticipantColumn[]): ExpandedTableSettings {
  const ids = new Set(available.map((column) => column.id));
  return {
    columns: DEFAULT_COLUMN_IDS.filter((id) => ids.has(id)),
    widths: {},
    search: "",
    filters: ids.has("status") ? activeRegistrationsFilter() : emptyFilter(),
    sorting: [],
    grouping: [],
    groupOrder: {},
    collapsed: [],
    highlight: false,
    studentsOnly: true,
    compared: {},
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const listOf = (items: string[]) => items.map((item) => `„${item}“`).join(", ");

/**
 * The settings `param` describes for a viewer offered `available` columns.
 * What cannot be restored is left at its default and explained in `notices`;
 * columns outside the viewer's field groups are omitted, and filters on them
 * or cancelled registrations they may not see are left out with a warning.
 */
export function readExpandedTable(
  param: unknown,
  available: readonly ParticipantColumn[],
  groups: readonly FieldGroup[],
): { settings: ExpandedTableSettings; notices: ExpandedTableNotice[] } {
  const defaults = defaultSettings(available);
  if (!isRecord(param)) {
    return {
      settings: defaults,
      notices: [{ tone: "warning", text: "Настройките в адреса не могат да бъдат прочетени. Показан е изгледът по подразбиране." }],
    };
  }
  const notices: ExpandedTableNotice[] = [];
  const v1 = param.v === 1;
  if (param.v !== undefined && param.v !== EXPANDED_TABLE_VERSION && !v1) {
    notices.push({ tone: "info", text: "Адресът е от друга версия на таблицата. Възстановени са съвместимите настройки." });
  }

  const byId = new Map(available.map((column) => [column.id, column]));
  let columns = defaults.columns;
  if (param.columns !== undefined) {
    if (Array.isArray(param.columns) && param.columns.every((id) => typeof id === "string")) {
      const ids = [...new Set(param.columns as string[])];
      const unavailable = ids.filter((id) => !byId.has(id) && PARTICIPANT_COLUMNS.some((column) => column.id === id));
      const unknown = ids.filter((id) => !byId.has(id) && !unavailable.includes(id));
      if (unavailable.length) {
        notices.push({
          tone: "info",
          text: `Колони, които не са достъпни с вашите права, са пропуснати: ${listOf(
            unavailable.map((id) => PARTICIPANT_COLUMNS.find((column) => column.id === id)!.label),
          )}.`,
        });
      }
      if (unknown.length) notices.push({ tone: "info", text: `Непознати колони са пропуснати: ${listOf(unknown)}.` });
      const kept = ids.filter((id) => byId.has(id));
      if (kept.length) columns = kept;
      else notices.push({ tone: "info", text: "Няма колони за показване от адреса. Показани са колоните по подразбиране." });
    } else {
      notices.push({ tone: "info", text: "Изборът на колони не може да бъде възстановен. Показани са колоните по подразбиране." });
    }
  }

  const widths: Record<string, number> = {};
  if (param.widths !== undefined) {
    const entries = isRecord(param.widths) ? Object.entries(param.widths) : [];
    let invalid = !isRecord(param.widths);
    for (const [id, width] of entries) {
      if (typeof width === "number" && Number.isFinite(width)) {
        if (byId.has(id)) widths[id] = clampWidth(width);
      } else invalid = true;
    }
    if (invalid) notices.push({ tone: "info", text: "Част от ширините на колоните не могат да бъдат възстановени." });
  }

  let search = defaults.search;
  if (param.search !== undefined) {
    if (typeof param.search === "string") search = param.search.slice(0, MAX_SEARCH_LENGTH);
    else notices.push({ tone: "warning", text: "Търсенето от адреса не може да бъде възстановено и не е приложено." });
  }

  let filters = v1 ? emptyFilter() : defaults.filters;
  if (param.filters !== undefined) {
    const read = readFilter(param.filters, available);
    // An unreadable filter keeps the one the table starts with.
    if (isRecord(param.filters) && Array.isArray(param.filters.items)) filters = read.filter;
    if (read.unavailable.length) {
      notices.push({
        tone: "warning",
        text: `Условията за ${listOf(read.unavailable)} не са приложени, защото тези полета не са достъпни с вашите права. Списъкът може да се различава от споделения.`,
      });
    }
    if (read.unknown.length) {
      notices.push({ tone: "warning", text: `Условията за непознати полета не са приложени: ${listOf(read.unknown)}.` });
    }
    if (read.invalid) {
      notices.push({ tone: "warning", text: "Част от условията на филтъра са невалидни и не са приложени." });
    }
  }

  // Version 1 left the cancelled registrations out unless `includeCancelled`.
  if (v1 && byId.has("status")) {
    if (param.includeCancelled === true) {
      if (!canIncludeCancelled(groups)) {
        notices.push({ tone: "warning", text: "Отказаните регистрации не са включени: нямате право да ги виждате." });
      }
    } else {
      if (param.includeCancelled !== undefined && param.includeCancelled !== false) {
        notices.push({ tone: "info", text: "Изборът дали да се включат отказаните регистрации не може да бъде възстановен." });
      }
      filters = {
        join: "and",
        items: [
          activeCondition(),
          ...(filters.join === "and" ? filters.items : filters.items.length ? [filters] : []),
        ],
      };
    }
  }

  let sorting = defaults.sorting;
  if (param.sorting !== undefined) {
    const read = readSorting(param.sorting, available);
    sorting = read.sorting;
    if (read.unavailable.length) {
      notices.push({ tone: "info", text: `Подреждането по ${listOf(read.unavailable)} е пропуснато: тези полета не са достъпни с вашите права.` });
    }
    if (read.unknown.length) {
      notices.push({ tone: "info", text: `Подреждането по непознати полета е пропуснато: ${listOf(read.unknown)}.` });
    }
    if (read.invalid) notices.push({ tone: "info", text: "Част от подреждането не може да бъде възстановено." });
  }

  let grouping = defaults.grouping;
  let groupingChanged = false;
  if (param.grouping !== undefined) {
    const read = readGrouping(param.grouping, available);
    grouping = read.grouping;
    groupingChanged = read.unavailable.length + read.unknown.length > 0 || read.invalid;
    if (read.unavailable.length) {
      notices.push({
        tone: "warning",
        text: `Групирането по ${listOf(read.unavailable)} не е приложено, защото тези полета не са достъпни с вашите права.`,
      });
    }
    if (read.unknown.length) {
      notices.push({ tone: "warning", text: `Групирането по непознати полета не е приложено: ${listOf(read.unknown)}.` });
    }
    if (read.invalid) notices.push({ tone: "warning", text: "Част от групирането не може да бъде възстановено." });
  }

  let groupOrder = defaults.groupOrder;
  if (param.groupOrder !== undefined) {
    const read = readGroupOrder(param.groupOrder, grouping);
    groupOrder = read.groupOrder;
    if (read.invalid) notices.push({ tone: "info", text: "Част от подреждането на групите по брой не може да бъде възстановено." });
  }

  let collapsed = defaults.collapsed;
  if (param.collapsed !== undefined) {
    const read = readCollapsed(param.collapsed, grouping.length);
    if (groupingChanged || read.invalid) {
      notices.push({ tone: "info", text: "Свитите групи не могат да бъдат възстановени. Всички групи са разгънати." });
    } else {
      collapsed = read.collapsed;
    }
  }

  let highlight = defaults.highlight;
  if (param.highlight === true) highlight = grouping.length > 0;
  else if (param.highlight !== undefined && param.highlight !== false) {
    notices.push({ tone: "info", text: "Изборът дали да се оцветят различните не може да бъде възстановен." });
  }

  let studentsOnly = defaults.studentsOnly;
  if (param.studentsOnly === false) studentsOnly = false;
  else if (param.studentsOnly !== undefined && param.studentsOnly !== true) {
    notices.push({ tone: "info", text: "Изборът дали да се оцветят само учениците не може да бъде възстановен." });
  }

  const compared: Record<string, boolean> = {};
  if (param.compared !== undefined) {
    const entries = isRecord(param.compared) ? Object.entries(param.compared) : [];
    let invalid = !isRecord(param.compared);
    for (const [id, chosen] of entries) {
      if (typeof chosen === "boolean") {
        if (byId.has(id)) compared[id] = chosen;
      } else invalid = true;
    }
    if (invalid) notices.push({ tone: "info", text: "Част от избора на колони за сравняване не може да бъде възстановен." });
  }

  const unsupported = Object.keys(param).filter((key) => !SETTING_KEYS.includes(key) && !(v1 && key === "includeCancelled"));
  if (unsupported.length) {
    notices.push({
      tone: "warning",
      text: `Изгледът не може да бъде възпроизведен напълно. От адреса не са приложени: ${listOf(unsupported)}.`,
    });
  }
  return {
    settings: {
      columns, widths, search, filters, sorting, grouping, groupOrder, collapsed, highlight,
      studentsOnly, compared,
    },
    notices,
  };
}

/** The URL parameter for `settings`, without what equals the defaults. */
export function expandedTableConfig(
  settings: ExpandedTableSettings,
  available: readonly ParticipantColumn[],
): ExpandedTableConfig {
  const config: ExpandedTableConfig = { v: EXPANDED_TABLE_VERSION };
  const defaults = defaultSettings(available);
  if (settings.columns.join() !== defaults.columns.join()) config.columns = settings.columns;
  if (Object.keys(settings.widths).length) config.widths = settings.widths;
  if (settings.search.trim()) config.search = settings.search;
  const filters = pruneFilter(settings.filters, available);
  if (JSON.stringify(filters) !== JSON.stringify(defaults.filters)) config.filters = filters;
  if (settings.sorting.length) config.sorting = sortingConfig(settings.sorting);
  if (settings.grouping.length) {
    config.grouping = settings.grouping;
    const groupOrder = Object.entries(settings.groupOrder).filter(([id]) => settings.grouping.includes(id));
    if (groupOrder.length) config.groupOrder = Object.fromEntries(groupOrder);
    if (settings.collapsed.length) config.collapsed = settings.collapsed;
    if (settings.highlight) config.highlight = true;
  }
  if (!settings.studentsOnly) config.studentsOnly = false;
  if (Object.keys(settings.compared).length) config.compared = settings.compared;
  return config;
}

export function isDefaultSettings(settings: ExpandedTableSettings, available: readonly ParticipantColumn[]): boolean {
  return Object.keys(expandedTableConfig(settings, available)).length === 1;
}

export function clampWidth(width: number): number {
  return Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width)));
}

/** Shows `id` at the end of the columns, or hides it; the last shown column stays. */
export function setColumnShown(settings: ExpandedTableSettings, id: string, shown: boolean): ExpandedTableSettings {
  const without = settings.columns.filter((column) => column !== id);
  if (shown) return { ...settings, columns: [...without, id] };
  return without.length ? { ...settings, columns: without } : settings;
}

/** Moves a shown column `offset` places along. */
export function moveColumn(settings: ExpandedTableSettings, id: string, offset: number): ExpandedTableSettings {
  const from = settings.columns.indexOf(id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= settings.columns.length) return settings;
  const columns = [...settings.columns];
  columns.splice(to, 0, ...columns.splice(from, 1));
  return { ...settings, columns };
}

export function setColumnWidths(settings: ExpandedTableSettings, widths: Record<string, number>): ExpandedTableSettings {
  return {
    ...settings,
    widths: Object.fromEntries(Object.entries(widths).map(([id, width]) => [id, clampWidth(width)])),
  };
}

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData, TValue> {
    /** The participant column a cell of the expanded participant table shows. */
    participantColumn?: ParticipantColumn;
  }
}

/**
 * The TanStack Table options for the expanded table: every available column,
 * shown, ordered and sized by `settings`, over the registrations its search
 * and filters select, in its sort order.
 */
export function expandedTableOptions({
  rows,
  available,
  settings,
  context,
}: {
  rows: readonly ParticipantRowDto[];
  available: readonly ParticipantColumn[];
  settings: ExpandedTableSettings;
  context: ParticipantColumnContext;
}): Pick<
  TableOptions<ParticipantRowDto>,
  "data" | "columns" | "state" | "getRowId" | "getCoreRowModel" | "enableColumnResizing" | "columnResizeMode"
> {
  const shown = new Set(settings.columns);
  const byId = new Map(available.map((column) => [column.id, column]));
  const columns: ColumnDef<ParticipantRowDto>[] = available.map((column) => ({
    id: column.id,
    header: column.label,
    accessorFn: (row) => column.value(row, context),
    size: column.size,
    minSize: MIN_COLUMN_WIDTH,
    maxSize: MAX_COLUMN_WIDTH,
    meta: { participantColumn: column },
  }));
  return {
    data: sortParticipantRows(
      filterParticipantRows(rows, {
        filter: settings.filters,
        search: settings.search,
        shown: settings.columns.flatMap((id) => byId.get(id) ?? []),
        available,
        context,
      }),
      settings.sorting,
      available,
      context,
    ),
    columns,
    state: {
      columnOrder: [...settings.columns, ...available.map((column) => column.id).filter((id) => !shown.has(id))],
      columnVisibility: Object.fromEntries(available.map((column) => [column.id, shown.has(column.id)])),
      columnSizing: settings.widths,
    },
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    enableColumnResizing: true,
    columnResizeMode: "onEnd",
  };
}
