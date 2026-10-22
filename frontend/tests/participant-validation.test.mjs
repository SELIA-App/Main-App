import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizePhoneNumber,
  validateBirthdateAndAge,
  validateBulgarianPhone,
  validateSingleCyrillicName,
} from "../src/ui/lib/participantValidation.ts";

test("names must be Cyrillic with at least two letters per part", () => {
  assert.equal(validateSingleCyrillicName("Мария", "Име"), null);
  assert.notEqual(validateSingleCyrillicName("Maria", "Име"), null);
  assert.notEqual(validateSingleCyrillicName("", "Име"), null);
});

test("a Bulgarian mobile phone is normalized and checked", () => {
  assert.equal(normalizePhoneNumber("+359 888 123 456"), "0888123456");
  assert.equal(validateBulgarianPhone("0888123456"), null);
  assert.notEqual(validateBulgarianPhone("12345"), null);
});

test("students are under 20, everyone else an adult", () => {
  assert.notEqual(validateBirthdateAndAge("1990-01-01", { isStudent: true }), null);
  assert.equal(validateBirthdateAndAge("1990-01-01", { isStudent: false }), null);
  assert.notEqual(validateBirthdateAndAge("", { isStudent: true }), null);
});
