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
