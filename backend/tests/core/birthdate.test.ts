import { describe, expect, test } from "bun:test";
import { isBirthdateInRange } from "../../src/core/entities/birthdate";

describe("isBirthdateInRange", () => {
  const today = new Date("2026-09-30T12:00:00.000Z");

  test("accepts both inclusive bounds and rejects dates outside them", () => {
    expect(isBirthdateInRange("1926-09-30", today)).toBe(true);
    expect(isBirthdateInRange("1926-09-29", today)).toBe(false);
    expect(isBirthdateInRange("2026-09-30", today)).toBe(true);
    expect(isBirthdateInRange("2026-10-01", today)).toBe(false);
  });

  test("uses the Europe/Sofia calendar date", () => {
    expect(
      isBirthdateInRange("2026-09-30", new Date("2026-09-29T22:30:00.000Z")),
    ).toBe(true);
  });
});
