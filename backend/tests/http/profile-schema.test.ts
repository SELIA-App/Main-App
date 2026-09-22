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
});
