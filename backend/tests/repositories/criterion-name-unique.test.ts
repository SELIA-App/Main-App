import { describe, expect, test } from "bun:test";
import {
  CriterionNameTakenError,
  UniqueConstraintError,
  type DatabaseService,
} from "../../src/core";
import { getCriterionRepository } from "../../src/repositories/criterion-repository";

function dbFailingWith(error: Error): DatabaseService {
  const fail = async () => {
    throw error;
  };
  return { create: fail, update: fail } as unknown as DatabaseService;
}

const input = {
  eventId: "e1",
  categoryId: "c1",
  subcategoryId: null,
  phaseId: null,
  name: "Идея",
  maxPoints: 10,
  isAutomatic: false,
  position: 0,
};

describe("criterionRepository duplicate names", () => {
  const repo = getCriterionRepository(
    dbFailingWith(new UniqueConstraintError("criteria_name_unique")),
  );

  test("create turns the name index violation into a 409 domain error", async () => {
    const error = await repo.create(input).catch((e) => e);
    expect(error).toBeInstanceOf(CriterionNameTakenError);
    expect(error.status).toBe(409);
  });

  test("update does too", async () => {
    await expect(repo.update("id", { name: "Идея" })).rejects.toBeInstanceOf(
      CriterionNameTakenError,
    );
  });

  test("other unique violations pass through", async () => {
    const other = getCriterionRepository(
      dbFailingWith(new UniqueConstraintError("something_else")),
    );
    await expect(other.create(input)).rejects.toBeInstanceOf(
      UniqueConstraintError,
    );
  });
});
