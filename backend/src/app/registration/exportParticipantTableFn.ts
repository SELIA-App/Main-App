import ExcelJS from "exceljs";
import type { EventRepository, ParticipantTableReport } from "../../core";
import { ExportEventNotFoundError } from "../export/exportEventNotFoundError";

export interface ExportParticipantTablePayload {
  eventId: string;
  report: ParticipantTableReport;
}

export type ExportParticipantTableDependencies = {
  eventRepository: EventRepository;
};

export interface ExportParticipantTableResult {
  buffer: Uint8Array;
  filename: string;
}

const SHEET_NAME = "Участници";
const GROUP_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFEDEDED" },
};

const participants = (count: number) =>
  `${count} ${count === 1 ? "участник" : "участници"}`;

/**
 * Use-case: renders the expanded participant table the viewer configured as an
 * Excel workbook — the header, every participant row in the table's order,
 * each group's heading with its count and "Да" totals (grouped as an outline,
 * all levels expanded), and the overall totals.
 */
export async function exportParticipantTableFn(
  payload: ExportParticipantTablePayload,
  dependencies: ExportParticipantTableDependencies,
): Promise<ExportParticipantTableResult> {
  const event = await dependencies.eventRepository.get(payload.eventId);
  if (!event) {
    throw new ExportEventNotFoundError(
      `Състезанието не е намерено: ${payload.eventId}`,
    );
  }

  const { columns, lines, total } = payload.report;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SELIA Platform";
  workbook.created = new Date();
  const worksheet = workbook.addWorksheet(SHEET_NAME, {
    views: [{ state: "frozen", xSplit: 0, ySplit: 1, activeCell: "A2" }],
    properties: { outlineProperties: { summaryBelow: false, summaryRight: true } },
  });

  worksheet.columns = columns.map((column) => ({
    header: column.label,
    width: Math.min(Math.max(column.label.length + 4, 12), 50),
  }));
  worksheet.getRow(1).font = { bold: true };

  const withLabel = (label: string, sums: (number | null)[]) => {
    const values: (string | number)[] = sums.map((sum) => sum ?? "");
    values[0] = sums[0] == null ? label : `${label} · Да: ${sums[0]}`;
    return values;
  };

  for (const line of lines) {
    if (line.kind === "row") {
      const row = worksheet.addRow(line.cells);
      row.outlineLevel = line.depth;
      // A cell of several lines (e.g. the route under „Организиран“) shows them all.
      row.eachCell((cell) => {
        if (typeof cell.value === "string" && cell.value.includes("\n")) {
          cell.alignment = { wrapText: true, vertical: "top" };
        }
      });
      continue;
    }
    const row = worksheet.addRow(
      withLabel(`${line.label} · ${participants(line.count)}`, line.sums),
    );
    row.outlineLevel = line.depth;
    row.font = { bold: true };
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.fill = GROUP_FILL;
    });
    row.getCell(1).alignment = { indent: line.depth };
  }

  const totalRow = worksheet.addRow(
    withLabel(`Общо: ${participants(total.count)}`, total.sums),
  );
  totalRow.font = { bold: true };
  totalRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.border = { top: { style: "thin" } };
  });

  if (!lines.some((line) => line.kind === "group")) {
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: lines.length + 1, column: columns.length },
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const dateStr = new Date().toISOString().split("T")[0];
  return {
    buffer: new Uint8Array(buffer),
    filename: `participants-${event.slug || event.id}-${dateStr}.xlsx`,
  };
}
