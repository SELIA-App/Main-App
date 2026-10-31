import type { AdminParticipant } from "@/ui/pages/events/views/AdminParticipantsView";
import {
  ACCOMMODATION_LABELS,
  isCancelledRegistrationStatus,
  REGISTRATION_STATUS_LABELS,
  TRANSPORTATION_LABELS,
} from "../../core/entities/registration.ts";

export const EXPANDED_TABLE_VERSION = 1;

/**
 * The expanded participant table's configuration, kept in the `expanded` URL
 * parameter apart from the simple table's parameters. It describes
 * presentation only; the rows always come from the viewer's own participant
 * list.
 */
export interface ExpandedTableConfig {
  v: typeof EXPANDED_TABLE_VERSION;
}

/** Any `expanded` value opens the table; what cannot be read falls back to the defaults. */
export function parseExpandedTable(value: unknown): ExpandedTableConfig | undefined {
  if (value === undefined || value === null || value === false) return undefined;
  return { v: EXPANDED_TABLE_VERSION };
}

export function openExpandedTable<S extends { expanded?: ExpandedTableConfig }>(search: S): S {
  return { ...search, expanded: search.expanded ?? { v: EXPANDED_TABLE_VERSION } };
}

export function closeExpandedTable<S extends { expanded?: ExpandedTableConfig }>(search: S): S {
  return { ...search, expanded: undefined };
}

export interface ExpandedParticipantColumn {
  id: string;
  label: string;
  /** Width in px. */
  size: number;
  value: (row: AdminParticipant) => string | number | null;
}

export const DEFAULT_EXPANDED_COLUMNS: ExpandedParticipantColumn[] = [
  { id: "code", label: "Код", size: 90, value: (row) => row.code },
  { id: "name", label: "Име", size: 240, value: (row) => row.name },
  { id: "status", label: "Статус", size: 150, value: (row) => REGISTRATION_STATUS_LABELS[row.status] },
  { id: "role", label: "Роля", size: 120, value: (row) => row.role },
  {
    id: "category",
    label: "Категория",
    size: 170,
    value: (row) => (row.registration?.categoryId ? row.category : null),
  },
  { id: "subcategory", label: "Група по клас", size: 140, value: (row) => row.subcategoryName },
  { id: "grade", label: "Клас", size: 70, value: (row) => row.registration?.grade ?? null },
  {
    id: "school",
    label: "Училище",
    size: 220,
    value: (row) => row.schoolShortName ?? row.schoolName,
  },
  {
    id: "settlement",
    label: "Населено място",
    size: 150,
    value: (row) => row.operational?.school?.settlement ?? row.registration?.settlement ?? null,
  },
  {
    id: "transport",
    label: "Транспорт",
    size: 180,
    value: (row) =>
      row.registration?.transportationType
        ? TRANSPORTATION_LABELS[row.registration.transportationType]
        : null,
  },
  {
    id: "accommodation",
    label: "Настаняване",
    size: 160,
    value: (row) =>
      row.registration?.accommodationType
        ? ACCOMMODATION_LABELS[row.registration.accommodationType]
        : null,
  },
];

export interface ExpandedTableView {
  columns: ExpandedParticipantColumn[];
  rows: AdminParticipant[];
}

/** The columns and rows the expanded table shows for `config`. */
export function expandedTableView(
  _config: ExpandedTableConfig,
  participants: AdminParticipant[],
): ExpandedTableView {
  return {
    columns: DEFAULT_EXPANDED_COLUMNS,
    rows: participants.filter((row) => !isCancelledRegistrationStatus(row.status)),
  };
}
