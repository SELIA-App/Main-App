import { describe, expect, test } from "bun:test";
import { participantProfileNameSchema } from "../../src/core";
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

  test("accepts correctly placed hyphens and spaces in profile names", () => {
    expect(
      patchProfileFieldsSchema.safeParse({
        givenName: "Анна-Мария",
        middleName: "Иванова Петрова",
        familyName: "Стоянова-Димитрова",
      }).success,
    ).toBe(true);
  });

  test("requires every profile name to be between 2 and 32 characters", () => {
    for (const field of ["givenName", "middleName", "familyName"] as const) {
      expect(
        patchProfileFieldsSchema.safeParse({ [field]: "А" }).success,
      ).toBe(false);
      expect(
        patchProfileFieldsSchema.safeParse({ [field]: "АБ" }).success,
      ).toBe(true);
      expect(
        patchProfileFieldsSchema.safeParse({ [field]: "А".repeat(32) })
          .success,
      ).toBe(true);
      expect(
        patchProfileFieldsSchema.safeParse({ [field]: "А".repeat(33) })
          .success,
      ).toBe(false);
    }
  });

  test("rejects blank profile names and values without two letters", () => {
    for (const field of ["givenName", "middleName", "familyName"] as const) {
      for (const value of [
        "",
        " ",
        "   ",
        "\t\n",
        "--",
        "А-",
        "-Аб",
        "Аб-",
        "А----Б",
        "А  Б",
        "А\tБ",
        "А\nБ",
        "''Аб",
        "А Б",
      ]) {
        expect(
          patchProfileFieldsSchema.safeParse({ [field]: value }).success,
        ).toBe(false);
      }
    }
  });

  test("returns English diagnostic messages for invalid profile names", () => {
    for (const [value, message] of [
      ["А", "Името трябва да съдържа поне 2 символа"],
      ["А".repeat(33), "Името не може да е по-дълго от 32 символа"],
      [
        "Ivan",
        "Името трябва да съдържа само букви на кирилица, единични интервали, тирета или апострофи",
      ],
      [
        "А Б",
        "Всяка част от името трябва да съдържа поне две букви на кирилица",
      ],
    ] as const) {
      const result = patchProfileFieldsSchema.safeParse({ givenName: value });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.message)).toContain(
          message,
        );
      }
    }
  });

  test("requires all three valid participant names before registration", () => {
    const validProfile = {
      givenName: "Иван",
      middleName: "Петров",
      familyName: "Иванов",
    };

    expect(participantProfileNameSchema.safeParse(validProfile).success).toBe(
      true,
    );
    expect(
      participantProfileNameSchema.safeParse({
        ...validProfile,
        givenName: null,
      }).success,
    ).toBe(false);
    expect(
      participantProfileNameSchema.safeParse({
        ...validProfile,
        middleName: "John",
      }).success,
    ).toBe(false);
    expect(
      participantProfileNameSchema.safeParse({
        ...validProfile,
        familyName: "А".repeat(33),
      }).success,
    ).toBe(false);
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
