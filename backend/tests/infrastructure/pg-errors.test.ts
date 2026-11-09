import { describe, expect, test } from "bun:test";
import { UniqueConstraintError } from "../../src/core";
import {
  isSerializationFailure,
  translateWriteError,
} from "../../src/infrastructure/db/database-service";

const wrapped = (cause: object) =>
  Object.assign(new Error("Failed query"), { cause });

describe("recognising Postgres errors", () => {
  test("a duplicate wrapped by drizzle is a unique-constraint error", () => {
    const error = translateWriteError(
      wrapped({ code: "23505", constraint_name: "registrations_pkey" }),
    );
    expect(error).toBeInstanceOf(UniqueConstraintError);
  });

  test("a duplicate straight from the driver is one too", () => {
    expect(translateWriteError({ code: "23505" })).toBeInstanceOf(
      UniqueConstraintError,
    );
  });

  test("other errors pass through unchanged", () => {
    const other = wrapped({ code: "23503" });
    expect(translateWriteError(other)).toBe(other);
  });

  test("a serialization failure is retryable, wrapped or not", () => {
    expect(isSerializationFailure(wrapped({ code: "40001" }))).toBe(true);
    expect(isSerializationFailure({ code: "40P01" })).toBe(true);
    expect(isSerializationFailure(wrapped({ code: "23505" }))).toBe(false);
  });
});
