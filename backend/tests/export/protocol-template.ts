import ExcelJS from "exceljs";

/** A 1x1 PNG made up for the tests; not any contest's logo. */
export const TEST_LOGO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

export interface TemplateOptions {
  /** Sheets to leave out. */
  skip?: ("Публичен" | "Общ" | "Жури")[];
  /** Run after the sheets are built, to break or change them. */
  tweak?: (wb: ExcelJS.Workbook) => void;
}

const FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1F3864" },
};

/**
 * A made-up Protocol template: a header with a merged, filled, rich-text cell
 * and a logo, a sample row, a criterion column (D), and for „Общ“ and „Жури“ a
 * signature block, a footer marker and a second picture below the table.
 */
export async function buildTemplate(options: TemplateOptions = {}): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const logo = wb.addImage({ buffer: TEST_LOGO as never, extension: "png" });

  const sheet = (name: "Публичен" | "Общ" | "Жури") => {
    if (options.skip?.includes(name)) return;
    const ws = wb.addWorksheet(name, {
      pageSetup: {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        ...(name === "Жури" ? { paperSize: 5 as never } : {}),
      },
      headerFooter:
        name === "Публичен"
          ? {}
          : name === "Общ"
            ? { oddFooter: "&C{{категория}}" }
            : { oddFooter: "&CЖури: {{ Име на журито }}" },
    });
    ws.getColumn(1).width = 8;
    ws.getColumn(2).width = 30;
    ws.getColumn(3).width = 22;
    ws.getColumn(4).width = 14;
    ws.getColumn(5).width = 12;
    ws.getColumn(6).width = 12;

    ws.mergeCells("A1:F1");
    ws.getCell("A1").value = {
      richText: [
        { text: "Състезание ", font: { bold: true, size: 16, color: { argb: "FFFFFFFF" } } },
        { text: "{{ Категория }}", font: { italic: true, size: 12, color: { argb: "FFFFD966" } } },
      ],
    };
    ws.getCell("A1").fill = FILL;
    ws.getRow(1).height = 40;
    ws.addImage(logo, { tl: { col: 0.1, row: 0.1 } as never, ext: { width: 30, height: 30 } });
    ws.getCell("A2").value = "Възрастова група: {{възрастова група}}";

    ws.getCell("A3").value = "Място";
    ws.getCell("B3").value = "Име";
    ws.getCell("C3").value = "Училище";
    ws.getCell("D3").value = "{{име на критерия}} (макс. {{максимални точки на критерия}})";
    ws.getCell("E3").value = "Сбор";
    ws.getCell("F3").value = "Друго";
    for (const c of ["A3", "B3", "C3", "D3", "E3", "F3"]) {
      ws.getCell(c).border = { bottom: { style: "thin" } };
    }

    const juror = name === "Жури";
    ws.getCell("A4").value = "{{място в класирането}}";
    ws.getCell("B4").value = "{{три имена}}";
    ws.getCell("C4").value = "{{кратко име на училището}}";
    ws.getCell("D4").value = juror ? "{{точки на журито по критерия}}" : "{{средни точки по критерия}}";
    ws.getCell("E4").value = juror ? "{{резултат на журито}}" : "{{среден сбор от журитата}}";
    ws.getCell("F4").value = juror ? "{{клас}}" : "{{общ резултат}}";
    ws.getCell("A4").alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(4).height = 22;

    if (name === "Публичен") {
      ws.getCell("A6").value = "Благодарим на участниците";
    } else {
      ws.getCell("A6").value = "Оценил:";
      ws.getCell("A7").value = name === "Общ" ? "{{имена на журитата}}" : "{{име на журито}}";
      // Across the whole table, so the jurors of „Общ“ go one below the other.
      if (name === "Общ") ws.mergeCells("A7:F7");
      ws.getCell("A8").value = "Край на протокола";
      ws.addImage(logo, { tl: { col: 5, row: 8 } as never, ext: { width: 20, height: 20 } });
    }
  };

  sheet("Публичен");
  sheet("Общ");
  sheet("Жури");
  options.tweak?.(wb);
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
