import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../src/lib/csv.ts";
import { jurorRowsFromCsv, passwordRows } from "../src/lib/jurorImport.ts";

test("reads the rows by the header, in any order and case", () => {
  const csv = parseCsv(
    "ТЕЛЕФОН;Имейл;Име;Фамилия\n0888 111 111;ana@example.com;Ана;Петрова\n;maria@example.com;;\n",
    "auto",
  );
  assert.deepEqual(jurorRowsFromCsv(csv), {
    rows: [
      { givenName: "Ана", familyName: "Петрова", email: "ana@example.com", phone: "0888 111 111" },
      { email: "maria@example.com" },
    ],
  });
});

test("a file without an e-mail or phone column, without rows or too long is refused", () => {
  assert.match(jurorRowsFromCsv(parseCsv("Име,Фамилия\nАна,Петрова")).error, /„Имейл“ или „Телефон“/);
  assert.equal(jurorRowsFromCsv(parseCsv("Имейл\n")).error, "Файлът няма редове с данни.");
  const long = `Имейл\n${Array.from({ length: 201 }, (_, i) => `a${i}@x.io`).join("\n")}`;
  assert.match(jurorRowsFromCsv(parseCsv(long)).error, /201 реда/);
});

test("the passwords file keeps the names as typed", () => {
  const created = [
    { subject: "u1", name: "Ана Мария Петрова", email: "ana@example.com", phone: null, password: "Pw_1" },
    { subject: "u2", name: "Иван Иванов", email: "ivan@example.com", phone: null, password: "Pw_2" },
  ];
  const typed = [{ givenName: "Ана Мария", familyName: "Петрова", email: "ANA@example.com", phone: "1" }];
  assert.deepEqual(passwordRows(created, typed), [
    ["Ана Мария", "Петрова", "ana@example.com", "Pw_1"],
    ["Иван", "Иванов", "ivan@example.com", "Pw_2"],
  ]);
});
