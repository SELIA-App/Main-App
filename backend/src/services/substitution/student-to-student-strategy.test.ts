import { expect, test } from "bun:test";
import { registration } from "../../../tests/accommodation/fakes";
import type { SubstitutionInput } from "../../core";
import { StudentToStudentSubstitutionStrategy } from "./student-to-student-strategy";
const strategy = new StudentToStudentSubstitutionStrategy();
function input(): SubstitutionInput {
  return {
    source: registration({
      id: "r1",
      guardianType: "teacher",
      participantGroupId: "team",
      categoryId: "11111111-1111-4111-8111-111111111111",
      grade: 10,
      diet: "vegetarian",
      tshirtSize: "l",
      tshirtGender: "male",
      parentName: "Мария Петрова",
      parentPhoneNumber: "0888123456",
    }),
    replacementSubject: "new",
    participantCode: "12345",
  };
}

test("only a student can be substituted", () => {
  const candidate = input();
  candidate.source.participationRole = "teacher";
  expect(() => strategy.createRegistration(candidate)).toThrow();
});

test("inherits travel, school, payment and companion but nothing personal", () => {
  const candidate = input();
  candidate.source.payment = { all: { payerType: "school" } };
  const result = strategy.createRegistration(candidate);
  expect(result).toMatchObject({
    code: "12345",
    logtoSubject: "new",
    grade: null,
    parentName: null,
    parentPhoneNumber: null,
    diet: null,
    tshirtSize: null,
    tshirtGender: null,
    status: "confirmed",
    cancelledAt: null,
    cancelledBySubject: null,
    cancellationReason: null,
  });
  // Category, bracket and group live on the main participation, which starts empty.
  for (const key of ["participantGroupId", "categoryId", "subcategoryId"]) {
    expect(result).not.toHaveProperty(key);
  }
  for (const key of [
    "schoolId",
    "region",
    "settlement",
    "accommodationType",
    "transportationType",
    "transportationOptions",
    "guardianType",
    "guardianSubject",
    "guardianName",
    "guardianPhoneNumber",
    "payment",
  ] as const)
    expect(result[key]).toEqual(candidate.source[key]);
  expect(result.payment).not.toBe(candidate.source.payment);
});

test("room transfers are disabled; source assignment remains and replacement room is not auto-assigned", () => {
  expect(strategy.resolveRoom("male", "male", "room")).toEqual({
    removeSourceAssignment: false,
    replacementRoomId: null,
  });
  expect(strategy.resolveRoom("female", null, "room")).toEqual({
    removeSourceAssignment: false,
    replacementRoomId: null,
  });
  expect(
    strategy.resolveRoom("male", "male", null).removeSourceAssignment,
  ).toBe(false);
});
