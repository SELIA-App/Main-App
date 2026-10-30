import assert from "node:assert/strict";
import test from "node:test";
import {
  participantLabel,
  tieGroups,
  validateScoringSearch,
  visibleBoardRows,
} from "../src/ui/lib/scoringBoard.ts";

const row = (code, total, extra = {}) => ({
  code,
  firstName: `Име${code}`,
  total,
  myState: "todo",
  capacityReached: false,
  ...extra,
});

test("ties group totals > 0 shared by two or more, highest first", () => {
  const groups = tieGroups([
    row("1", 10),
    row("2", 10.001),
    row("3", 0),
    row("4", 0),
    row("5", 12.5),
    row("6", 12.5),
    row("7", 9),
  ]);
  assert.deepEqual([...groups.entries()], [
    ["12.50", 0],
    ["10.00", 1],
  ]);
});

test("searches by code or first name, then sorts by total with code as tiebreak", () => {
  const rows = [row("10", 5), row("2", 7), row("3", 5)];
  assert.deepEqual(
    visibleBoardRows(rows, { query: "", mineOnly: false, sort: "total", direction: "desc" }).map((r) => r.code),
    ["2", "3", "10"],
  );
  assert.deepEqual(
    visibleBoardRows(rows, { query: "", mineOnly: false, sort: "code", direction: "asc" }).map((r) => r.code),
    ["2", "3", "10"],
  );
  assert.deepEqual(
    visibleBoardRows(rows, { query: "име1", mineOnly: false, sort: "code", direction: "asc" }).map((r) => r.code),
    ["10"],
  );
});

test("'mine only' hides what I finished and what is already full", () => {
  const rows = [
    row("1", 0),
    row("2", 0, { myState: "finished" }),
    row("3", 0, { capacityReached: true }),
    row("4", 0, { myState: "draft" }),
  ];
  assert.deepEqual(
    visibleBoardRows(rows, { query: "", mineOnly: true, sort: "code", direction: "asc" }).map((r) => r.code),
    ["1", "4"],
  );
});

test("'duplicates only' keeps the participants sharing a total", () => {
  const rows = [row("1", 10), row("2", 10), row("3", 7), row("4", 0), row("5", 0)];
  assert.deepEqual(
    visibleBoardRows(rows, {
      query: "",
      mineOnly: false,
      duplicatesOnly: true,
      sort: "code",
      direction: "asc",
    }).map((r) => r.code),
    ["1", "2"],
  );
});

test("search params keep only known values", () => {
  assert.deepEqual(
    validateScoringSearch({ scope: "a:", sort: "total", dir: "up", mine: "true" }),
    { scope: "a:", sort: "total", dir: undefined, mine: true },
  );
  assert.equal(participantLabel({ code: "7", firstName: null }), "#7");
  assert.equal(participantLabel({ code: "7", firstName: "Ана" }), "#7 · Ана");
});
