import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../src/lib/csv.ts";

test("parses the score CSV shape and trims its headers", () => {
  const parsed = parseCsv(
    "Име, Оценка, Получени точки, Общо\n494424, Мн. добър 4.60, 26, 40\n",
  );

  assert.deepEqual(parsed.headers, ["Име", "Оценка", "Получени точки", "Общо"]);
  assert.equal(parsed.rows[0][0].trim(), "494424");
  assert.equal(parsed.rows[0][2].trim(), "26");
});

test("supports quoted commas, escaped quotes, CRLF, and a UTF-8 BOM", () => {
  const parsed = parseCsv(
    '\uFEFFId,Label,Score\r\n"12,34","A ""quoted"" label",9.5\r\n',
  );

  assert.deepEqual(parsed.headers, ["Id", "Label", "Score"]);
  assert.deepEqual(parsed.rows, [["12,34", 'A "quoted" label', "9.5"]]);
});

test("auto takes the semicolons Excel writes in a Bulgarian locale", () => {
  const parsed = parseCsv("Име;Фамилия;Имейл\r\nАна;Петрова, Иванова;ana@example.com\r\n", "auto");
  assert.deepEqual(parsed.headers, ["Име", "Фамилия", "Имейл"]);
  assert.deepEqual(parsed.rows, [["Ана", "Петрова, Иванова", "ana@example.com"]]);
  assert.deepEqual(parseCsv("a,b\n1,2", "auto").rows, [["1", "2"]]);
});
