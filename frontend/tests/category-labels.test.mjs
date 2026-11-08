import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_LABELS,
  boardLabelNames,
  boardRowLabelNames,
  NO_LABEL,
  labelAfterCategoryChange,
  labelDraftBody,
  labelDraftChanged,
  labelDraftError,
  labelMissingMessage,
  labelMix,
  labelRequired,
  labelToSend,
  labelsOfCategory,
  matchesLabelFilter,
  moveLabel,
} from "../src/ui/lib/categoryLabels.ts";

const game = {
  id: "game",
  labels: [
    { id: "d", name: "Дизайн" },
    { id: "c", name: "Концепция" },
  ],
};
const poetry = { id: "poetry", labels: [] };
const categories = [game, poetry, { id: "legacy" }];

test("the picker belongs to a category with labels only", () => {
  assert.equal(labelRequired(categories, "game"), true);
  assert.equal(labelRequired(categories, "poetry"), false);
  assert.equal(labelRequired(categories, "legacy"), false);
  assert.equal(labelRequired(categories, ""), false);
  assert.equal(labelRequired(categories, null), false);
  assert.deepEqual(labelsOfCategory(categories, "game").map((l) => l.name), [
    "Дизайн",
    "Концепция",
  ]);
  assert.deepEqual(labelsOfCategory(categories, "missing"), []);
});

test("changing the category clears the choice, keeping it only inside the same category", () => {
  assert.equal(labelAfterCategoryChange(categories, "game", "d"), "d");
  assert.equal(labelAfterCategoryChange(categories, "poetry", "d"), "");
  assert.equal(labelAfterCategoryChange(categories, "", "d"), "");
  assert.equal(labelAfterCategoryChange(categories, "game", ""), "");
  assert.equal(labelAfterCategoryChange(categories, "game", null), "");
});

test("only the label of a category with labels is sent", () => {
  assert.equal(labelToSend(categories, "game", "d"), "d");
  assert.equal(labelToSend(categories, "game", ""), null);
  assert.equal(labelToSend(categories, "poetry", "d"), null);
  // A choice left over from another category is not sent.
  assert.equal(labelToSend(categories, "game", "gone"), null);
});

test("a missing label is reported only where one is required", () => {
  assert.equal(labelMissingMessage(categories, "game", ""), "Изберете етикет");
  assert.equal(labelMissingMessage(categories, "game", "c"), null);
  assert.equal(labelMissingMessage(categories, "poetry", ""), null);
});

test("the label filter: all, none, or one name", () => {
  assert.equal(matchesLabelFilter("Дизайн", ALL_LABELS), true);
  assert.equal(matchesLabelFilter(null, ALL_LABELS), true);
  assert.equal(matchesLabelFilter(null, NO_LABEL), true);
  assert.equal(matchesLabelFilter("Дизайн", NO_LABEL), false);
  assert.equal(matchesLabelFilter("Дизайн", "Дизайн"), true);
  assert.equal(matchesLabelFilter("Концепция", "Дизайн"), false);
  assert.equal(matchesLabelFilter(null, "Дизайн"), false);
});

test("a group's mix lists labels in the category's order", () => {
  const order = ["Дизайн", "Концепция"];
  assert.equal(
    labelMix(["Концепция", "Дизайн", "Дизайн", "Дизайн", "Концепция"], order),
    "3 Дизайн · 2 Концепция",
  );
  assert.equal(labelMix(["Концепция"], order), "1 Концепция");
});

test("people without a label are counted last, and a group of none has no mix", () => {
  const order = ["Дизайн", "Концепция"];
  assert.equal(labelMix(["Дизайн", null, undefined], order), "1 Дизайн · 2 без етикет");
  assert.equal(labelMix([null, null], order), "");
  assert.equal(labelMix([], order), "");
});

test("a label no longer in the category's order is still counted", () => {
  assert.equal(labelMix(["Стар", "Дизайн"], ["Дизайн"]), "1 Дизайн · 1 Стар");
});

test("the label list: empty and repeated names are errors, case aside", () => {
  assert.equal(labelDraftError([{ name: "Дизайн" }, { name: "Концепция" }]), null);
  assert.match(labelDraftError([{ name: "  " }]), /задължително/);
  assert.match(
    labelDraftError([{ name: "Дизайн" }, { id: "x", name: " дизайн " }]),
    /Дизайн.*повтаря|повтаря/,
  );
  assert.equal(labelDraftError([]), null);
});

test("the label list is saved trimmed, in order, with ids only where it has them", () => {
  assert.deepEqual(
    labelDraftBody([{ id: "c", name: " Концепция " }, { name: "Звук" }]),
    [{ id: "c", name: "Концепция" }, { name: "Звук" }],
  );
});

test("the label list changed: names, order, additions or removals", () => {
  const saved = game.labels;
  assert.equal(labelDraftChanged(saved, saved), false);
  assert.equal(labelDraftChanged([{ id: "d", name: "Дизайн " }, saved[1]], saved), false);
  assert.equal(labelDraftChanged([{ id: "d", name: "Арт" }, saved[1]], saved), true);
  assert.equal(labelDraftChanged([saved[1], saved[0]], saved), true);
  assert.equal(labelDraftChanged([saved[0]], saved), true);
  assert.equal(labelDraftChanged([...saved, { name: "Нов" }], saved), true);
});

test("moving a label", () => {
  assert.deepEqual(moveLabel(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(moveLabel(["a", "b", "c"], 0, 1), ["b", "a", "c"]);
  assert.deepEqual(moveLabel(["a", "b"], 0, 5), ["a", "b"]);
  assert.deepEqual(moveLabel(["a", "b"], -1, 0), ["a", "b"]);
});

test("a board's label names: a person's own, or a group's members', distinct in first-seen order", () => {
  const rows = [
    { categoryLabelName: "Концепция" },
    { categoryLabelName: null },
    { categoryLabelName: "Дизайн" },
    { categoryLabelName: "Концепция" },
    { categoryLabelName: null, group: { members: [{ categoryLabelName: "Звук" }, { categoryLabelName: "Дизайн" }] } },
  ];
  assert.deepEqual(boardLabelNames(rows), ["Концепция", "Дизайн", "Звук"]);
  assert.deepEqual(boardLabelNames([{ categoryLabelName: null }]), []);
  assert.deepEqual(boardRowLabelNames(rows[4]), ["Звук", "Дизайн"]);
  assert.deepEqual(boardRowLabelNames({}), [null]);
});
