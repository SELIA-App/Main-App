import { describe, expect, it } from "bun:test";
import { toCsv } from "../src/ui/lib/csv";

describe("toCsv", () => {
  it("quotes regular CSV values without changing their contents", () => {
    expect(toCsv(["Име"], [["Иван \"Тест\""]])).toBe(
      '"Име"\r\n"Иван ""Тест"""',
    );
  });

  it("emits selected identifier columns as Excel text", () => {
    const csv = toCsv(
      ["Телефон", "ЕИК", "Име"],
      [["+359888123456", "1234567890123", "Фирма ООД"]],
      { excelTextColumnIndexes: new Set([0, 1]) },
    );

    expect(csv).toBe(
      '"Телефон","ЕИК","Име"\r\n"=""+359888123456""","=""1234567890123""","Фирма ООД"',
    );
  });

  it("keeps empty identifier cells empty", () => {
    expect(
      toCsv(["Телефон"], [[""]], {
        excelTextColumnIndexes: new Set([0]),
      }),
    ).toBe('"Телефон"\r\n""');
  });
});
