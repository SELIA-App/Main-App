export type ColumnGroup =
  | "identity"
  | "contact"
  | "academic"
  | "competition"
  | "preferences"
  | "guardian"
  | "status";

export const COLUMN_GROUP_LABELS: Record<ColumnGroup, string> = {
  identity: "Идентичност & Име",
  contact: "Контакти",
  academic: "Училище & Клас",
  competition: "Състезание",
  preferences: "Мерки & Меню",
  guardian: "Настойник / Родител",
  status: "Статус & Администрация",
};

export interface ExportColumn<TRow> {
  id: string;
  label: string;
  group: ColumnGroup;
  groupLabel?: string;
  getValue: (row: TRow) => string | number | boolean | null | undefined;
  type?: "string" | "number" | "date" | "boolean";
  width?: number;
  defaultSelected?: boolean;
}

export interface ExportDefinition<TRow> {
  domain: string;
  sheetName: string;
  columns: ExportColumn<TRow>[];
}
