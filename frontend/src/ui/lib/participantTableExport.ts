import type { ParticipantRowDto, ParticipantTableReport } from "@/core/entities/participant-list";
import { toCsv } from "./csv.ts";
import {
  exportColumnValue,
  type ParticipantColumn,
  type ParticipantColumnContext,
} from "./participantColumns.ts";
import {
  displayLines,
  groupLabel,
  summarize,
  type GroupSummary,
  type ParticipantTableGroup,
} from "./participantGrouping.ts";

/**
 * The expanded table as exported: its shown columns in their order, every
 * participant it lists in table order — collapsed groups included — the
 * group headings with their counts and „Да“ totals, and the overall totals.
 */
export function participantTableReport({
  rows,
  groups,
  shown,
  available,
  context,
}: {
  /** The table's rows: searched, filtered and sorted. */
  rows: readonly ParticipantRowDto[];
  groups: readonly ParticipantTableGroup[];
  shown: readonly ParticipantColumn[];
  available: readonly ParticipantColumn[];
  context: ParticipantColumnContext;
}): ParticipantTableReport {
  const sums = ({ sums: byId }: GroupSummary) =>
    shown.map((column) => (column.summable ? (byId[column.id] ?? 0) : null));
  const total = summarize(rows, available, context);
  return {
    columns: shown.map((column) => ({ label: column.label, summable: column.summable })),
    lines: displayLines(rows, groups, []).map((line) =>
      line.kind === "group"
        ? {
            kind: "group",
            depth: line.group.depth,
            label: groupLabel(line.group),
            count: line.group.count,
            sums: sums(line.group),
          }
        : {
            kind: "row",
            depth: line.depth,
            cells: shown.map((column) => exportColumnValue(column, column.value(line.row, context))),
          },
    ),
    total: { count: total.count, sums: sums(total) },
  };
}

/** The CSV export: the header and the participant rows only. */
export function participantTableCsv(report: ParticipantTableReport): string {
  return toCsv(
    report.columns.map((column) => column.label),
    report.lines.flatMap((line) => (line.kind === "row" ? [line.cells] : [])),
  );
}
