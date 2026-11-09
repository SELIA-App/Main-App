import assert from "node:assert/strict";
import test from "node:test";
import {
  canProceed,
  changeDialogRows,
  defaultRemovals,
  mainCategoryChangeIssues,
  applyAdditionalCategoryChanges,
  mainCategoryChoices,
  matchesParticipant,
  removalBlockedReason,
  removalsToSend,
} from "../src/ui/lib/participations.ts";

const row = (id, extra = {}) => ({
  id,
  isMain: false,
  categoryId: `c-${id}`,
  categoryName: `Категория ${id}`,
  subcategoryId: null,
  turnedInAt: null,
  affected: false,
  ...extra,
});
const issues = (participations, affectedParticipationIds) => ({
  code: "main_category_change_affects_participations",
  affectedParticipationIds,
  participations,
});

test("only the 409 with the main category code is recognised", () => {
  const body = issues([row("a")], ["a"]);
  assert.equal(mainCategoryChangeIssues({ status: 409, issues: body }), body);
  assert.equal(mainCategoryChangeIssues({ status: 400, issues: body }), null);
  assert.equal(
    mainCategoryChangeIssues({ status: 409, issues: { code: "other" } }),
    null,
  );
  assert.equal(mainCategoryChangeIssues(new Error("x")), null);
  assert.equal(mainCategoryChangeIssues(undefined), null);
});

test("the main participation is listed first and never removable", () => {
  const rows = changeDialogRows(
    issues([row("a", { affected: true }), row("m", { isMain: true })], ["a"]),
  );
  assert.deepEqual(rows.map((r) => r.id), ["m", "a"]);
  assert.equal(rows[0].removable, false);
  assert.equal(rows[1].removable, true);
});

test("an affected turned-in participation blocks proceeding and says why", () => {
  const rows = changeDialogRows(
    issues([row("a", { affected: true, turnedInAt: "2026-01-01T00:00:00Z" })], ["a"]),
  );
  assert.equal(rows[0].removable, false);
  assert.ok(rows[0].blockedReason);
  assert.equal(canProceed(rows), false);
});

test("a turned-in participation that is not affected does not block", () => {
  const rows = changeDialogRows(
    issues([row("a", { turnedInAt: "2026-01-01T00:00:00Z" }), row("b", { affected: true })], ["b"]),
  );
  assert.equal(canProceed(rows), true);
  assert.deepEqual(defaultRemovals(rows), ["b"]);
});

test("only chosen removable ids are sent", () => {
  const rows = changeDialogRows(
    issues([row("a", { affected: true }), row("b", { affected: true }), row("c")], ["a", "b"]),
  );
  assert.deepEqual(removalsToSend(rows, ["a", "c", "zzz"]), ["a"]);
});

test("removal is blocked for the main and for turned-in ones", () => {
  assert.equal(removalBlockedReason({ isMain: false, turnedInAt: null }), null);
  assert.ok(removalBlockedReason({ isMain: true, turnedInAt: null }));
  assert.ok(removalBlockedReason({ isMain: false, turnedInAt: "x" }));
});

test("additional-only categories are no main choice unless current", () => {
  const cats = [
    { id: "1", additionalOnly: false },
    { id: "2", additionalOnly: true },
    { id: "3", additionalOnly: true },
  ];
  assert.deepEqual(mainCategoryChoices(cats, null).map((c) => c.id), ["1"]);
  assert.deepEqual(mainCategoryChoices(cats, "3").map((c) => c.id), ["1", "3"]);
});

test("a participant is found by every word of code and name, and by any of their categories", () => {
  const person = {
    basics: {
      code: "A12",
      name: "Иван Петров",
      categoryId: "main",
      additionalCategories: [{ categoryId: "extra" }],
    },
  };
  assert.equal(matchesParticipant(person, "иван a12", undefined), true);
  assert.equal(matchesParticipant(person, "иван георгиев", undefined), false);
  assert.equal(matchesParticipant(person, "", "main"), true);
  assert.equal(matchesParticipant(person, "", "extra"), true);
  assert.equal(matchesParticipant(person, "", "other"), false);
});

const listed = (id, additionalCategories = [], categoryId = "main") => ({
  id,
  basics: { categoryId, additionalCategories },
});
const poetry = { participationId: "p1", categoryId: "poetry", name: "Поезия" };
const change = (registrationId, additionalCategories, extra = {}) => ({
  registrationId,
  active: true,
  categoryId: "main",
  additionalCategories,
  ...extra,
});

test("a polled addition or removal lands on its row; an unchanged row is left alone", () => {
  const rows = [listed("a"), listed("b", [poetry])];
  const applied = applyAdditionalCategoryChanges(rows, [
    change("a", [poetry]),
    change("b", [poetry]),
  ]);
  assert.equal(applied.reload, false);
  assert.deepEqual(applied.changed, ["a"]);
  assert.deepEqual(applied.rows[0].basics.additionalCategories, [poetry]);
  assert.equal(applied.rows[1], rows[1]);

  const removed = applyAdditionalCategoryChanges(rows, [change("b", [])]);
  assert.deepEqual(removed.rows[1].basics.additionalCategories, []);
});

test("a changed main category lands too", () => {
  const applied = applyAdditionalCategoryChanges(
    [listed("a")],
    [change("a", [], { categoryId: "other" })],
  );
  assert.deepEqual(applied.changed, ["a"]);
  assert.equal(applied.rows[0].basics.categoryId, "other");
});

test("someone new or cancelled since reloads the list", () => {
  const rows = [listed("a")];
  assert.equal(applyAdditionalCategoryChanges(rows, [change("x", [])]).reload, true);
  assert.equal(
    applyAdditionalCategoryChanges(rows, [change("a", [], { active: false })]).reload,
    true,
  );
  assert.equal(
    applyAdditionalCategoryChanges(rows, [change("x", [], { active: false })]).reload,
    false,
  );
});
