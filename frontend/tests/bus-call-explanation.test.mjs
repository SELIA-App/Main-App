import assert from "node:assert/strict";
import test from "node:test";
import {
  CALL_STATUS_SHORT_LABELS,
  busCallExplanation,
} from "../src/ui/components/accommodation/labels.ts";

test("the long status gets a short caption for the phone", () => {
  assert.equal(CALL_STATUS_SHORT_LABELS.not_called, "Не е звъняно");
  assert.equal(CALL_STATUS_SHORT_LABELS.call_again, "Звънни пак");
  assert.equal(CALL_STATUS_SHORT_LABELS.called, "Прозвънян");
});

test("the explanation says what the next press does", () => {
  assert.match(busCallExplanation("not_called", true), /става жълто/);
  assert.match(busCallExplanation("call_again", true), /става зелено/);
  assert.match(busCallExplanation("called", true), /става червено/);
});

test("who cannot change the status is not told to press", () => {
  for (const status of ["not_called", "call_again", "called"]) {
    assert.doesNotMatch(busCallExplanation(status, false), /натискане/);
  }
});
