import assert from "node:assert/strict";
import test from "node:test";
import { historyValue } from "../src/lib/scheduleHistory.ts";

test("audiences read as labels, none as everyone", () => {
  assert.equal(historyValue("audiences", ["students", "jury"]), "Ученици, Жури");
  assert.equal(historyValue("audiences", []), "Всички");
});

test("dates read as dd.MM.yyyy, nothing as a dash", () => {
  assert.equal(historyValue("date", "2026-10-29"), "29.10.2026");
  assert.equal(historyValue("location", null), "—");
  assert.equal(historyValue("notes", ""), "—");
  assert.equal(historyValue("links", []), "—");
});

test("lists are joined", () => {
  assert.equal(historyValue("owners", ["А — микрофони", "Б"]), "А — микрофони, Б");
});
