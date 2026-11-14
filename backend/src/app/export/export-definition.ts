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
