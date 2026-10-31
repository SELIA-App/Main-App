import { getCoreRowModel, type ColumnDef, type TableOptions } from "@tanstack/react-table";
import type { ParticipantRowDto } from "@/core/entities/participant-list";
import { isCancelledRegistrationStatus } from "../../core/entities/registration.ts";
import {
  PARTICIPANT_COLUMNS,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "./participantColumns.ts";

export const EXPANDED_TABLE_VERSION = 1;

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
}

/** The settings the table applies, with every default filled in. */
export interface ExpandedTableSettings {
  columns: string[];
  widths: Record<string, number>;
}

export interface ExpandedTableNotice {
  /** `warning`: the table cannot show the view the link describes. */
  tone: "info" | "warning";
  text: string;
}

export const DEFAULT_COLUMN_IDS = [
  "code", "name", "status", "role", "category", "subcategory", "grade", "school",
  "settlement", "transport", "accommodation",
] as const;

export const MIN_COLUMN_WIDTH = 60;
export const MAX_COLUMN_WIDTH = 800;

/** Settings this version cannot apply yet, by their name in a saved link. */
const UNSUPPORTED_SETTINGS: Record<string, string> = {
  search: "търсенето",
  filters: "филтрите",
  sorting: "подреждането",
  grouping: "групирането",
  collapsed: "свитите групи",
  includeCancelled: "показването на отказани регистрации",
};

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
  return { columns: DEFAULT_COLUMN_IDS.filter((id) => ids.has(id)), widths: {} };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const listOf = (items: string[]) => items.map((item) => `„${item}“`).join(", ");

/**
 * The settings `param` describes for a viewer offered `available` columns.
 * What cannot be restored is left at its default and explained in `notices`;
 * columns outside the viewer's field groups are omitted.
 */
export function readExpandedTable(
  param: unknown,
  available: readonly ParticipantColumn[],
): { settings: ExpandedTableSettings; notices: ExpandedTableNotice[] } {
  const defaults = defaultSettings(available);
  if (!isRecord(param)) {
    return {
      settings: defaults,
      notices: [{ tone: "warning", text: "Настройките в адреса не могат да бъдат прочетени. Показан е изгледът по подразбиране." }],
    };
  }
  const notices: ExpandedTableNotice[] = [];
  if (param.v !== undefined && param.v !== EXPANDED_TABLE_VERSION) {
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

  const unsupported = Object.keys(param).filter((key) => !["v", "columns", "widths"].includes(key));
  if (unsupported.length) {
    notices.push({
      tone: "warning",
      text: `Изгледът не може да бъде възпроизведен напълно: ${unsupported
        .map((key) => UNSUPPORTED_SETTINGS[key] ?? `„${key}“`)
        .join(", ")} от адреса не са приложени.`,
    });
  }
  return { settings: { columns, widths }, notices };
}

/** The URL parameter for `settings`, without what equals the defaults. */
export function expandedTableConfig(
  settings: ExpandedTableSettings,
  available: readonly ParticipantColumn[],
): ExpandedTableConfig {
  const config: ExpandedTableConfig = { v: EXPANDED_TABLE_VERSION };
  const defaults = defaultSettings(available).columns;
  if (settings.columns.join() !== defaults.join()) config.columns = settings.columns;
  if (Object.keys(settings.widths).length) config.widths = settings.widths;
  return config;
}

export function isDefaultSettings(settings: ExpandedTableSettings, available: readonly ParticipantColumn[]): boolean {
  const config = expandedTableConfig(settings, available);
  return !config.columns && !config.widths;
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
 * shown, ordered and sized by `settings`, over the active registrations.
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
    data: rows.filter((row) => !isCancelledRegistrationStatus(row.basics.status)),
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
