import assert from "node:assert/strict";
import test from "node:test";
import { activeDayOf, dayTabLabelOf, nearestDayOf, todayInSofia, validateDaySearch } from "../src/lib/scheduleFormat.ts";

const dates = ["2026-10-22", "2026-10-23", "2026-10-24"];

test("activeDayOf keeps the picked day while it exists", () => {
  assert.equal(activeDayOf(dates, "2026-10-24", "2026-10-23"), "2026-10-24");
});

test("activeDayOf falls back to today, then to the first day", () => {
  assert.equal(activeDayOf(dates, "2026-10-30", "2026-10-23"), "2026-10-23");
  assert.equal(activeDayOf(dates, null, "2026-11-01"), "2026-10-22");
  assert.equal(activeDayOf([], null, "2026-11-01"), undefined);
});

test("todayInSofia uses the Sofia calendar day", () => {
  // 22:30 UTC on 28 Oct is already 29 Oct in Sofia (UTC+2 in winter).
  assert.equal(todayInSofia(new Date("2026-10-28T22:30:00Z")), "2026-10-29");
});

test("dayTabLabelOf puts the weekday and date first, the Day label second", () => {
  assert.deepEqual(dayTabLabelOf("2026-10-23", "Ден 1"), { date: "пт 23.10", day: "Ден 1" });
  assert.deepEqual(dayTabLabelOf("2026-10-20", null), { date: "вт 20.10", day: null });
});

test("nearestDayOf: today, else the first before, the last after, the next in a gap", () => {
  const days = ["2026-10-22", "2026-10-23", "2026-10-26"];
  assert.equal(nearestDayOf(days, "2026-10-23"), "2026-10-23");
  assert.equal(nearestDayOf(days, "2026-10-01"), "2026-10-22");
  assert.equal(nearestDayOf(days, "2026-11-01"), "2026-10-26");
  assert.equal(nearestDayOf(days, "2026-10-24"), "2026-10-26");
  assert.equal(nearestDayOf([], "2026-10-24"), undefined);
});

test("validateDaySearch keeps only a YYYY-MM-DD day", () => {
  assert.deepEqual(validateDaySearch({ day: "2026-10-23" }), { day: "2026-10-23" });
  assert.deepEqual(validateDaySearch({ day: "23.10" }), {});
  assert.deepEqual(validateDaySearch({ day: 5 }), {});
  assert.deepEqual(validateDaySearch({}), {});
});
