import assert from "node:assert/strict";
import test from "node:test";
import {
  areIdentifierValuesEqual,
  toComparableIdentifierValue,
} from "../src/core/entities/account.ts";

test("treats the same email as equal", () => {
  assert.equal(
    areIdentifierValuesEqual({
      type: "email",
      first: "person@example.com",
      second: "person@example.com",
    }),
    true,
  );
});

test("treats email values as equal despite surrounding whitespace and case", () => {
  assert.equal(
    areIdentifierValuesEqual({
      type: "email",
      first: "  Person@Example.COM ",
      second: "person@example.com",
    }),
    true,
  );
});

test("treats Logto phone values with and without a leading plus as equal", () => {
  assert.equal(
    areIdentifierValuesEqual({
      type: "phone",
      first: " +359888123456 ",
      second: "359888123456",
    }),
    true,
  );
});

test("normalizes whitespace before comparing identifiers", () => {
  assert.equal(
    toComparableIdentifierValue({ type: "email", value: " test@example.com " }),
    "test@example.com",
  );
});

test("does not treat a different identifier as equal", () => {
  assert.equal(
    areIdentifierValuesEqual({
      type: "email",
      first: "person@example.com",
      second: "other@example.com",
    }),
    false,
  );
});
