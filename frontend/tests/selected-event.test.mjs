import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveSelectedSlug,
  swapEventSlug,
} from "../src/ui/lib/selectedEvent.ts";

const allowed = [{ slug: "a" }, { slug: "b" }];

test("a remembered event that is still allowed is the selected one", () => {
  assert.equal(resolveSelectedSlug("b", allowed), "b");
});

test("nothing remembered, or no longer allowed, falls back to the picker", () => {
  assert.equal(resolveSelectedSlug(null, allowed), undefined);
  assert.equal(resolveSelectedSlug("gone", allowed), undefined);
  assert.equal(resolveSelectedSlug("a", []), undefined);
});

test("switching event keeps the page", () => {
  assert.equal(swapEventSlug("/scoring/a/turn-in", "a", "b"), "/scoring/b/turn-in");
  assert.equal(swapEventSlug("/accommodation/a", "a", "b"), "/accommodation/b");
  assert.equal(swapEventSlug("/scoring", "a", "b"), null);
});
