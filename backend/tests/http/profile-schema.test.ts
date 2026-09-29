import { describe, expect, test } from "bun:test";
import { patchProfileFieldsSchema } from "../../src/http/openapi/schemas";

describe("participant profile patch schema", () => {
  test("accepts the supported Logto gender values", () => {
    expect(patchProfileFieldsSchema.safeParse({ gender: "male" }).success).toBe(
      true,
    );
    expect(
      patchProfileFieldsSchema.safeParse({ gender: "female" }).success,
    ).toBe(true);
  });

  test("rejects unsupported gender values", () => {
    expect(
      patchProfileFieldsSchema.safeParse({ gender: "unspecified" }).success,
    ).toBe(false);
  });

  test("accepts apostrophes in every profile name field", () => {
    expect(
      patchProfileFieldsSchema.safeParse({
        givenName: "О'Донъл",
        middleName: "Д'Артанян",
        familyName: "К'Ол",
      }).success,
    ).toBe(true);
  });

  test("validates birthdate age and allows an omitted birthdate", () => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Sofia",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .formatToParts(new Date())
        .map(({ type, value }) => [type, value]),
    ) as Record<"year" | "month" | "day", string>;
    const today = `${parts.year}-${parts.month}-${parts.day}`;
    const shiftDate = (isoDate: string, years: number, days: number) => {
      const [year, month, day] = isoDate.split("-").map(Number);
      const date = new Date(Date.UTC(year!, month! - 1, day!));
      date.setUTCFullYear(date.getUTCFullYear() - years);
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };

    expect(
      patchProfileFieldsSchema.safeParse({
        birthdate: shiftDate(today, 50, 0),
      }).success,
    ).toBe(true);
    expect(
      patchProfileFieldsSchema.safeParse({
        birthdate: shiftDate(today, 101, 0),
      }).success,
    ).toBe(false);
    expect(
      patchProfileFieldsSchema.safeParse({
        birthdate: shiftDate(today, 0, 2),
      }).success,
    ).toBe(false);
    expect(patchProfileFieldsSchema.safeParse({}).success).toBe(true);
  });
});
