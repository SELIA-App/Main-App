import { z } from "zod";

/**
 * The expanded participant table as the viewer configured it, laid out for an
 * Excel workbook (`POST /events/:eventId/export/participant-table`, ADR 0008).
 * The SPA builds it from the participant list it already received, so it holds
 * only fields the caller's permissions unlocked; the server renders it and adds
 * no data of its own.
 */
export const MAX_REPORT_COLUMNS = 100;
export const MAX_REPORT_LINES = 20_000;
export const MAX_REPORT_GROUP_DEPTH = 3;

const count = z.number().int().min(0);
/** Per column: how many rows answer "Да", or null for a column that is not summed. */
const sums = z.array(count.nullable()).max(MAX_REPORT_COLUMNS);

export const participantTableReportLineSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("group"),
    depth: z.number().int().min(0).max(MAX_REPORT_GROUP_DEPTH - 1),
    label: z.string().max(500),
    count,
    sums,
  }),
  z.object({
    kind: z.literal("row"),
    depth: z.number().int().min(0).max(MAX_REPORT_GROUP_DEPTH),
    cells: z
      .array(z.union([z.string().max(4000), z.number()]))
      .max(MAX_REPORT_COLUMNS),
  }),
]);

export const participantTableReportSchema = z
  .object({
    columns: z
      .array(
        z.object({ label: z.string().min(1).max(200), summable: z.boolean() }),
      )
      .min(1)
      .max(MAX_REPORT_COLUMNS),
    lines: z.array(participantTableReportLineSchema).max(MAX_REPORT_LINES),
    total: z.object({ count, sums }),
  })
  .superRefine((report, ctx) => {
    const width = report.columns.length;
    if (report.total.sums.length !== width) {
      ctx.addIssue({
        code: "custom",
        path: ["total", "sums"],
        message: "Expected one value per column",
      });
    }
    report.lines.forEach((line, index) => {
      const values = line.kind === "row" ? line.cells : line.sums;
      if (values.length !== width) {
        ctx.addIssue({
          code: "custom",
          path: ["lines", index],
          message: "Expected one value per column",
        });
      }
    });
  });

export type ParticipantTableReport = z.infer<typeof participantTableReportSchema>;
export type ParticipantTableReportLine = z.infer<
  typeof participantTableReportLineSchema
>;
