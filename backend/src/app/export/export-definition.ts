export type ColumnGroup =
  | "identity"
  | "contact"
  | "academic"
  | "competition"
  | "preferences"
  | "guardian"
  | "billing"
  | "accommodation"
  | "logistics"
  | "status";

export const COLUMN_GROUP_LABELS: Record<ColumnGroup, string> = {
  identity: "Основни данни",
  contact: "Контакти",
  academic: "Училище и клас",
  competition: "Състезание",
  preferences: "Предпочитания и логистика",
  guardian: "Настойник / Родител",
  billing: "Фирмени данни",
  accommodation: "Настаняване",
  logistics: "Логистика",
  status: "Статус и администрация",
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
