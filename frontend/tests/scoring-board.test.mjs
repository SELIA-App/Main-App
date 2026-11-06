import assert from "node:assert/strict";
import test from "node:test";
import {
  clampPoints,
  formatPoints,
  headerLines,
  juryPointStep,
  snapPoints,
  mergeActivity,
  mergeBoardChanges,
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
    { scope: "a:", sort: "total", dir: undefined, mine: true, expanded: undefined },
  );
  assert.equal(validateScoringSearch({ expanded: "true" }).expanded, true);
  assert.equal(validateScoringSearch({ expanded: "1" }).expanded, undefined);
  assert.equal(participantLabel({ code: "7", firstName: null }), "#7");
  assert.equal(participantLabel({ code: "7", firstName: "Ана" }), "#7 · Ана");
});

test("polled rows replace the board's rows; only the differing ones count as changed", () => {
  const board = { scope: {}, participants: [row("1", 5), row("2", 6)].map((r) => ({ ...r, registrationId: r.code })) };
  const same = { ...board.participants[0] };
  const changed = { ...board.participants[1], total: 9 };
  const result = mergeBoardChanges(board, [same, changed], []);
  assert.equal(result.reload, false);
  assert.deepEqual(result.changed, ["2"]);
  assert.equal(result.board.participants[1].total, 9);
  assert.equal(result.board.participants[0], board.participants[0]);

  const unchanged = mergeBoardChanges(board, [same], ["gone-elsewhere"]);
  assert.equal(unchanged.reload, false);
  assert.equal(unchanged.board, board);
  assert.deepEqual(unchanged.changed, []);
});

test("a new row, or a listed one the poll says is gone, reloads the board", () => {
  const board = { participants: [{ ...row("1", 5), registrationId: "1" }] };
  assert.deepEqual(mergeBoardChanges(board, [{ ...row("3", 1), registrationId: "3" }], []), { reload: true });
  assert.deepEqual(mergeBoardChanges(board, [], ["1"]), { reload: true });
});

test("the activity feed skips repeats and keeps the newest first", () => {
  const feed = [{ id: 2 }, { id: 1 }];
  assert.equal(mergeActivity(feed, [{ id: 2 }], 50), feed);
  assert.deepEqual(mergeActivity(feed, [{ id: 2 }, { id: 3 }, { id: 4 }], 3), [{ id: 4 }, { id: 3 }, { id: 2 }]);
});

test("a long criterion name splits into two lines at the middle word", () => {
  assert.deepEqual(headerLines("Въздействие"), ["Въздействие"]);
  assert.deepEqual(headerLines("Правопис и пунктуация"), ["Правопис и", "пунктуация"]);
  assert.deepEqual(headerLines("Емоционално Въздействие и Лично Отношение"), [
    "Емоционално Въздействие",
    "и Лично Отношение",
  ]);
  assert.deepEqual(headerLines("Стилистика и Овладяност на Стила"), ["Стилистика и", "Овладяност на Стила"]);
  assert.deepEqual(headerLines("Безинтервалнодългоимекритерий"), ["Безинтервалнодългоимекритерий"]);
});

test("'only unchecked' keeps work turned in but not yet fully scored; 'only not turned in' the rest", () => {
  const rows = [
    row("1", 0, { turnedIn: false, finishedJurors: 0, maxExaminers: 2 }),
    row("2", 0, { turnedIn: true, finishedJurors: 1, maxExaminers: 2 }),
    row("3", 0, { turnedIn: true, finishedJurors: 2, maxExaminers: 2 }),
    row("4", 0, { turnedIn: true, finishedJurors: 0, maxExaminers: 0 }),
    row("5", 0, { turnedIn: true, finishedJurors: 1, maxExaminers: 0 }),
  ];
  const codes = (submission) =>
    visibleBoardRows(rows, { query: "", mineOnly: false, submission, sort: "code", direction: "asc" }).map((r) => r.code);
  assert.deepEqual(codes("unchecked"), ["2", "4"]);
  assert.deepEqual(codes("not_turned_in"), ["1"]);
  assert.deepEqual(codes(undefined), ["1", "2", "3", "4", "5"]);
});

test("an admin's 'only unscored' keeps who the jury has not yet fully scored", () => {
  const rows = [
    row("1", 0, { turnedIn: false, finishedJurors: 0, maxExaminers: 2 }),
    row("2", 0, { turnedIn: true, finishedJurors: 1, maxExaminers: 2 }),
    row("3", 0, { turnedIn: true, finishedJurors: 2, maxExaminers: 2, myState: "finished" }),
  ];
  assert.deepEqual(
    visibleBoardRows(rows, { query: "", mineOnly: false, unscoredOnly: true, sort: "code", direction: "asc" }).map((r) => r.code),
    ["1", "2"],
  );
});

test("points stay within 0…max, on the grid, shown with one decimal", () => {
  assert.equal(clampPoints("13", 12), "12.0");
  assert.equal(clampPoints("7.5", 12), "7.5");
  assert.equal(clampPoints("", 12), "");
  assert.equal(snapPoints("7.3", 12, 0.5), "7.5");
  assert.equal(snapPoints("7.2", 12, 0.5), "7.0");
  assert.equal(snapPoints("11.9", 12, 1), "12.0");
  assert.equal(juryPointStep(0.25), 0.5);
  assert.equal(juryPointStep(1), 1);
  assert.equal(formatPoints(7), "7,0");
  assert.equal(formatPoints(7.25), "7,3");
  assert.equal(formatPoints(null), "—");
});
