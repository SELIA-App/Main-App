import assert from "node:assert/strict";
import test from "node:test";
import { mainCategories } from "../src/ui/lib/mainCategories.ts";

test("additional-only categories are not offered as a main category", () => {
  const list = [
    { id: "a", additionalOnly: false },
    { id: "b", additionalOnly: true },
    { id: "c" },
  ];
  assert.deepEqual(mainCategories(list).map((c) => c.id), ["a", "c"]);
});

test("the input list is left unchanged", () => {
  const list = [{ id: "a", additionalOnly: true }];
  mainCategories(list);
  assert.equal(list.length, 1);
});

test("only students are offered a main category, others only to clear one they hold", async () => {
  const { offersMainCategory } = await import("../src/ui/lib/mainCategories.ts");
  assert.equal(offersMainCategory("student", ""), true);
  assert.equal(offersMainCategory("teacher", ""), false);
  assert.equal(offersMainCategory("", ""), false);
  assert.equal(offersMainCategory("teacher", "cat"), true);
  assert.equal(offersMainCategory(undefined, null), false);
});

test("ticking „Само допълнителна“ also hides the category from public data, still changeable", async () => {
  const { hiddenAfterAdditionalOnly } = await import("../src/ui/lib/mainCategories.ts");
  assert.equal(hiddenAfterAdditionalOnly(true, false), true);
  assert.equal(hiddenAfterAdditionalOnly(true, true), true);
  // Unticking leaves the other box as set.
  assert.equal(hiddenAfterAdditionalOnly(false, true), true);
  assert.equal(hiddenAfterAdditionalOnly(false, false), false);
});
