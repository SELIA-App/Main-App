import { deflateSync } from "node:zlib";
import ExcelJS from "exceljs";
import { SHEET_NAMES, type SheetKind } from "./markers";

/** A neutral placeholder picture (a blue square with a light one inside), never a real logo. */
export function placeholderLogoPng(size = 64): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3); // filter byte 0
    for (let x = 0; x < size; x++) {
      const inner = x > size / 4 && x < (size * 3) / 4 && y > size / 4 && y < (size * 3) / 4;
      const [r, g, b] = inner ? [0xdd, 0xe6, 0xf5] : [0x4a, 0x6f, 0xa5];
      row.set([r, g, b], 1 + x * 3);
    }
    rows.push(row);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF4A6FA5" },
};

const THIN: Partial<ExcelJS.Borders> = {
  top: { style: "thin" },
  bottom: { style: "thin" },
  left: { style: "thin" },
  right: { style: "thin" },
};

interface Column {
  label: string;
  marker: string;
  width: number;
}

/** A column of the table: its Bulgarian label and the marker of the sample row. */
const col = (label: string, marker: string, width: number): Column => ({
  label,
  marker: `{{${marker}}}`,
  width,
});

const PARTICIPANT_COLUMNS: Column[] = [
  col("Място", "място в класирането", 8),
  col("№", "номер на участника", 8),
  col("Участник", "три имена", 28),
  col("Участник (съкратено бащино)", "три имена със съкратено бащино", 28),
  col("Училище", "училище", 32),
  col("Училище (кратко)", "кратко име на училището", 18),
  col("Населено място на училището", "населено място на училището", 20),
  col("Населено място на участника", "населено място на участника", 20),
  col("Клас", "клас", 8),
  col("Група", "група участници", 20),
];

const TOTAL_COLUMNS: Record<SheetKind, Column[]> = {
  public: [
    col("Среден сбор от журитата", "среден сбор от журитата", 14),
    col("Автоматични критерии", "точки от автоматичните критерии", 14),
    col("Общ резултат", "общ резултат", 12),
  ],
  overall: [
    col("Среден сбор от журитата", "среден сбор от журитата", 14),
    col("Автоматични критерии", "точки от автоматичните критерии", 14),
    col("Общ резултат", "общ резултат", 12),
  ],
  juror: [col("Резултат на журито", "резултат на журито", 14)],
};

const CRITERION_POINTS: Record<SheetKind, string> = {
  public: "средни точки по критерия",
  overall: "средни точки по критерия",
  juror: "точки на журито по критерия",
};

/**
 * A made-up Protocol template with the three sheets and every marker each one
 * allows (markers.ts). Neutral on purpose: a placeholder header and picture, so
 * organizers replace them with their own. Downloaded from the export dialog.
 */
export async function buildSampleTemplate(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const logo = wb.addImage({ buffer: placeholderLogoPng() as never, extension: "png" });

  for (const kind of ["public", "overall", "juror"] as const) {
    const ws = wb.addWorksheet(SHEET_NAMES[kind], {
      pageSetup: {
        paperSize: 9, // A4
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    const columns = [
      ...PARTICIPANT_COLUMNS,
      col(
        "{{име на критерия}} (макс. {{максимални точки на критерия}})",
        CRITERION_POINTS[kind],
        18,
      ),
      ...TOTAL_COLUMNS[kind],
    ];
    columns.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.width;
    });
    const last = columns.length;

    // Header: a filled merged cell with rich text, the markers and a picture.
    ws.mergeCells(1, 1, 1, last);
    const title = ws.getCell(1, 1);
    title.value = {
      richText: [
        { text: "Протокол · ", font: { bold: true, size: 16, color: { argb: "FFFFFFFF" } } },
        { text: "{{категория}}", font: { bold: true, size: 16, color: { argb: "FFFFFFFF" } } },
        { text: " · ", font: { size: 14, color: { argb: "FFDDE6F5" } } },
        { text: "{{възрастова група}}", font: { italic: true, size: 14, color: { argb: "FFDDE6F5" } } },
      ],
    };
    title.fill = HEADER_FILL;
    title.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(1).height = 48;
    ws.addImage(logo, { tl: { col: 0.2, row: 0.1 } as never, ext: { width: 44, height: 44 } });

    // Column labels.
    columns.forEach((c, i) => {
      const cell = ws.getCell(3, i + 1);
      cell.value = c.label;
      cell.font = { bold: true };
      cell.alignment = { wrapText: true, horizontal: "center", vertical: "middle" };
      cell.border = THIN;
    });
    ws.getRow(3).height = 36;

    // The sample row, repeated for every participant.
    columns.forEach((c, i) => {
      const cell = ws.getCell(4, i + 1);
      cell.value = c.marker;
      cell.border = THIN;
      cell.alignment = { vertical: "middle", horizontal: i <= 1 || i > 7 ? "center" : "left" };
    });
    ws.getRow(4).height = 22;

    // Signature block: „Оценил:“, then a narrow cell with a line to sign on and the juror's name under
    // it. A name cell narrower than the table puts the jurors of „Общ“ side by side (and on a new row
    // when they do not fit); across the whole table they would go one below the other.
    if (kind !== "public") {
      ws.getCell(6, 2).value = "Оценил:";
      ws.mergeCells(7, 3, 7, 4);
      ws.getCell(7, 3).border = { bottom: { style: "thin" } };
      ws.getCell(7, 4).border = { bottom: { style: "thin" } };
      ws.getRow(7).height = 36;
      ws.mergeCells(8, 3, 8, 4);
      ws.getCell(8, 3).value = kind === "overall" ? "{{имена на журитата}}" : "{{име на журито}}";
      ws.getCell(8, 3).font = { bold: true };
      ws.getCell(8, 3).alignment = { horizontal: "center" };
    }
  }

  return new Uint8Array(await wb.xlsx.writeBuffer());
}
