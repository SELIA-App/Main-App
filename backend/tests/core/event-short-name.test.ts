import { describe, expect, test } from "bun:test";
import { createEventInputSchema, updateEventInputSchema } from "../../src/core";

const base = {
  name: "Републиканско състезание 2026",
  slug: "spring-2026",
  startsAt: "2026-11-01T00:00:00Z",
  endsAt: "2026-11-03T00:00:00Z",
};

describe("event short name", () => {
  test("is required for a new event", () => {
    const result = createEventInputSchema.safeParse(base);
    expect(result.success).toBe(false);
    expect(
      createEventInputSchema.safeParse({ ...base, shortName: "   " }).error?.issues[0]
        ?.message,
    ).toBe("Краткото име е задължително");
  });

  test("is trimmed and capped at 10 characters", () => {
    expect(
      createEventInputSchema.parse({ ...base, shortName: " ПРОЛЕТ 2026 " }).shortName,
    ).toBe("ПРОЛЕТ 2026");
    expect(
      createEventInputSchema.safeParse({ ...base, shortName: "ПРОЛЕТ 2026!" }).error
        ?.issues[0]?.message,
    ).toBe("Краткото име може да е най-много 10 символа");
  });

  test("an update may leave it out, but not blank it", () => {
    expect(updateEventInputSchema.safeParse({ name: "Ново" }).success).toBe(true);
    expect(updateEventInputSchema.safeParse({ shortName: "" }).success).toBe(false);
  });
});
