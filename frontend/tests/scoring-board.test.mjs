import assert from "node:assert/strict";
import test from "node:test";
import {
  formatPoints,
  headerLines,
  pointsError,
  mergeActivity,
  mergeBoardChanges,
  nothingToScoreReason,
  participantLabel,
  phaseLockReason,
  tieGroups,
  boardColumnOrder,
  defaultSortDirection,
  validateScoringSearch,
  visibleBoardRows,
} from "../src/ui/lib/scoringBoard.ts";

const row = (code, total, extra = {}) => ({
  code,
  name: `Име${code}`,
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

test("searches by code or name, then sorts by total with code as tiebreak", () => {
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

test("„Няма да дойде“ goes last in either order and out of the work-to-do filters", () => {
  const rows = [
    row("1", 0, { willAttend: false, turnedIn: false }),
    row("2", 9, { turnedIn: true }),
    row("3", 4, { turnedIn: true }),
  ];
  const codes = (options) =>
    visibleBoardRows(rows, { query: "", mineOnly: false, sort: "code", direction: "asc", ...options }).map(
      (r) => r.code,
    );
  assert.deepEqual(codes({}), ["2", "3", "1"]);
  assert.deepEqual(codes({ direction: "desc" }), ["3", "2", "1"]);
  assert.deepEqual(codes({ sort: "total", direction: "asc" }), ["3", "2", "1"]);
  assert.deepEqual(codes({ mineOnly: true }), ["2", "3"]);
  assert.deepEqual(codes({ submission: "not_turned_in" }), []);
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
    { scope: "a:", sort: "total", dir: undefined, mine: true, expanded: undefined, cols: undefined },
  );
  assert.equal(validateScoringSearch({ expanded: "true" }).expanded, true);
  assert.equal(validateScoringSearch({ expanded: "1" }).expanded, undefined);
  assert.equal(validateScoringSearch({ cols: "classic" }).cols, "classic");
  assert.equal(validateScoringSearch({ cols: "new" }).cols, undefined);
  assert.equal(participantLabel({ code: "7", name: null }), "7");
  assert.equal(participantLabel({ code: "7", name: "Ана" }), "7 · Ана");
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

test("an invalid points value says why; the value itself is left as typed", () => {
  assert.equal(pointsError("", 12), null);
  assert.equal(pointsError("7.3", 12), null);
  assert.equal(pointsError("12", 12), null);
  assert.equal(pointsError("13", 12), "Най-много 12 точки за този критерий.");
  assert.equal(pointsError("-1", 12), "Точките не могат да са по-малко от 0.");
  assert.equal(pointsError("7.25", 12), "Най-много един знак след запетаята, например 7,3.");
  assert.equal(formatPoints(7), "7,00");
  assert.equal(formatPoints(7.25), "7,25");
  assert.equal(formatPoints(null), "—");
});

test("the label filter narrows the rows; a group passes when any member has the label", () => {
  const rows = [
    row("1", 5, { categoryLabelName: "Дизайн" }),
    row("2", 4, { categoryLabelName: "Концепция" }),
    row("3", 3, { categoryLabelName: null }),
    row("4", 2, {
      group: { id: "g", name: "Ракета", members: [{ categoryLabelName: "Концепция" }, { categoryLabelName: null }] },
    }),
  ];
  const codes = (label) =>
    visibleBoardRows(rows, { query: "", mineOnly: false, label, sort: "code", direction: "asc" }).map((r) => r.code);
  assert.deepEqual(codes(undefined), ["1", "2", "3", "4"]);
  assert.deepEqual(codes("__all__"), ["1", "2", "3", "4"]);
  assert.deepEqual(codes("Дизайн"), ["1"]);
  assert.deepEqual(codes("Концепция"), ["2", "4"]);
  assert.deepEqual(codes("__none__"), ["3", "4"]);
});

test("a phase still to come is explained as not started, a past one as locked", () => {
  assert.equal(
    phaseLockReason("Финал", "Първи кръг", true),
    "Етап „Финал“ още не е започнал. Текущият етап е „Първи кръг“. Ще можете да оценявате, когато той стане текущ.",
  );
  assert.match(phaseLockReason("Първи кръг", "Финал"), /заключени/);
});

test("nothing to score: why, from the locked criteria's phases", () => {
  assert.equal(nothingToScoreReason([], "Финал"), null);
  assert.equal(
    nothingToScoreReason(
      [
        { phaseName: "Финал", upcoming: true },
        { phaseName: "Финал", upcoming: true },
      ],
      "Първи кръг",
    ),
    "Още не може да оценявате: разпределени сте за етап „Финал“, който още не е започнал. Текущият етап е „Първи кръг“. Оценяването ще се отвори, когато той стане текущ.",
  );
  assert.match(
    nothingToScoreReason([{ phaseName: "Първи кръг", upcoming: false }], "Финал"),
    /само администратор/,
  );
});

test("the new column order puts the points, status and actions right after the name", () => {
  const all = () => true;
  assert.deepEqual(boardColumnOrder("new", all), [
    "code", "name", "automatic", "mine", "jury", "total", "status", "actions",
    "subcategory", "label", "criteria",
  ]);
  assert.deepEqual(boardColumnOrder("classic", all), [
    "code", "name", "subcategory", "label", "criteria",
    "mine", "automatic", "jury", "total", "status", "actions",
  ]);
  assert.deepEqual(
    boardColumnOrder("new", (c) => c !== "automatic" && c !== "label"),
    ["code", "name", "mine", "jury", "total", "status", "actions", "subcategory", "criteria"],
  );
});

test("sorts by name, a group by its name, no name last", () => {
  const rows = [
    row("1", 0, { name: "Петър" }),
    row("2", 0, { name: null }),
    row("3", 0, { name: null, group: { name: "Ален отбор", members: [] } }),
    row("4", 0, { name: "Борис" }),
  ];
  const names = (direction) =>
    visibleBoardRows(rows, { query: "", mineOnly: false, sort: "name", direction }).map((r) => r.code);
  assert.deepEqual(names("asc"), ["3", "4", "1", "2"]);
  assert.deepEqual(names("desc"), ["1", "4", "3", "2"]);
  assert.equal(validateScoringSearch({ sort: "name" }).sort, "name");
});

test("sorts by any column; an empty cell goes last either way", () => {
  const rows = [
    row("1", 5, { subcategoryName: "8 клас", categoryLabelName: null, myTotal: 3, externalTotal: 1, juryTotal: 4, finishedJurors: 1, criteriaAverages: { c: 2 }, turnedIn: true }),
    row("2", 7, { subcategoryName: "5 клас", categoryLabelName: "Б", myTotal: null, externalTotal: 3, juryTotal: 0, finishedJurors: 0, criteriaAverages: {}, turnedIn: false }),
    row("3", 6, { subcategoryName: "10 клас", categoryLabelName: "А", myTotal: 9, externalTotal: 2, juryTotal: 6, finishedJurors: 2, criteriaAverages: { c: 8 }, turnedIn: true, myState: "finished" }),
  ];
  const codes = (sort, direction) =>
    visibleBoardRows(rows, { query: "", mineOnly: false, sort, direction }).map((r) => r.code);
  assert.deepEqual(codes("subcategory", "asc"), ["2", "1", "3"]);
  assert.deepEqual(codes("label", "asc"), ["3", "2", "1"]);
  assert.deepEqual(codes("label", "desc"), ["2", "3", "1"]);
  assert.deepEqual(codes("mine", "desc"), ["3", "1", "2"]);
  assert.deepEqual(codes("automatic", "desc"), ["2", "3", "1"]);
  assert.deepEqual(codes("jury", "asc"), ["1", "3", "2"]);
  assert.deepEqual(codes("criterion:c", "desc"), ["3", "1", "2"]);
});

test("a sort from the URL and the direction each column starts with", () => {
  assert.equal(validateScoringSearch({ sort: "criterion:abc" }).sort, "criterion:abc");
  assert.equal(validateScoringSearch({ sort: "criterion:" }).sort, undefined);
  assert.equal(validateScoringSearch({ sort: "status" }).sort, undefined);
  assert.equal(validateScoringSearch({ sort: "nope" }).sort, undefined);
  assert.equal(defaultSortDirection("total"), "desc");
  assert.equal(defaultSortDirection("criterion:abc"), "desc");
  assert.equal(defaultSortDirection("name"), "asc");
});
