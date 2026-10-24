import { expect, test } from "bun:test";
import { registration } from "../../../tests/accommodation/fakes";
import type { SubstitutionInput } from "../../core";
import { StudentToStudentSubstitutionStrategy } from "./student-to-student-strategy";
const strategy = new StudentToStudentSubstitutionStrategy();
const categoryId = "11111111-1111-4111-8111-111111111111";
function input(): SubstitutionInput {
  return {
    source: registration({
      id: "r1",
      guardianType: "teacher",
      participantGroupId: "team",
      diet: null,
      tshirtSize: null,
    }),
    replacementSubject: "new",
    participantCode: "12345",
    profile: {
      givenName: "Иван",
      middleName: "Петров",
      familyName: "Иванов",
      birthdate: "2010-10-15",
      gender: "male",
    },
    selection: { categoryId, grade: 10 },
    category: {
      id: categoryId,
      eventId: "event-1",
    } as SubstitutionInput["category"],
    subcategories: [
      { id: "bracket", categoryId, minGrade: null, maxGrade: null },
    ] as SubstitutionInput["subcategories"],
    today: new Date("2026-10-14T12:00:00Z"),
  };
}

test("requires all three Cyrillic names, valid birthdate and gender", () => {
  for (const field of [
    "givenName",
    "middleName",
    "familyName",
    "birthdate",
    "gender",
  ] as const) {
    for (const value of [null, "", "invalid"]) {
      const candidate = input();
      Object.assign(candidate.profile, { [field]: value });
      expect(() => strategy.createRegistration(candidate)).toThrow();
    }
  }
  for (const birthdate of ["2010-02-30", "2999-01-01", "1800-01-01"]) {
    const candidate = input();
    candidate.profile.birthdate = birthdate;
    expect(() => strategy.createRegistration(candidate)).toThrow();
  }
});

test("age 20 cap and exact age 18 standalone boundary", () => {
  const candidate = input();
  candidate.profile.birthdate = "2006-10-14";
  expect(() => strategy.createRegistration(candidate)).toThrow(/20/);
  candidate.profile.birthdate = "2006-10-15";
  expect(strategy.createRegistration(candidate).status).toBe("confirmed");
  candidate.source.guardianType = "standalone";
  candidate.profile.birthdate = "2008-10-15";
  const under18Reg = strategy.createRegistration(candidate);
  expect(under18Reg.status).toBe("confirmed");
  expect(under18Reg.guardianType).toBe("teacher");
  expect(under18Reg.guardianName).toBeNull();
  candidate.profile.birthdate = "2008-10-14";
  expect(strategy.createRegistration(candidate).guardianType).toBe("standalone");
  candidate.source.guardianType = "teacher";
  candidate.profile.birthdate = "2010-10-14";
  expect(strategy.createRegistration(candidate).guardianType).toBe("teacher");
});

test("nullable brackets, ambiguous bounds and category ownership", () => {
  const candidate = input();
  for (const [minGrade, maxGrade] of [
    [null, null],
    [10, null],
    [null, 10],
    [10, 10],
  ]) {
    Object.assign(candidate.subcategories[0]!, { minGrade, maxGrade });
    expect(strategy.createRegistration(candidate).subcategoryId).toBe(
      "bracket",
    );
  }
  candidate.subcategories[0]!.minGrade = 11;
  expect(() => strategy.createRegistration(candidate)).toThrow();
  candidate.subcategories[0]!.minGrade = null;
  candidate.subcategories.push({
    ...candidate.subcategories[0]!,
    id: "overlap",
  });
  expect(() => strategy.createRegistration(candidate)).toThrow();
  candidate.category.eventId = "foreign";
  expect(() => strategy.createRegistration(candidate)).toThrow();
});

test("inherits travel, school, payment and clothing but never team or parents", () => {
  const candidate = input();
  candidate.source.payment = { all: { payerType: "school" } };
  const result = strategy.createRegistration(candidate);
  expect(result).toMatchObject({
    participantGroupId: null,
    parentName: null,
    parentPhoneNumber: null,
    diet: "omnivore",
    tshirtSize: "m",
    tshirtGender: "male",
    status: "confirmed",
    attended: false,
    cancelledAt: null,
    cancelledBySubject: null,
    cancellationReason: null,
  });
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
  expect(strategy.resolveRoom("female", "male", "room")).toEqual({
    removeSourceAssignment: false,
    replacementRoomId: null,
  });
  expect(
    strategy.resolveRoom(null, "male", "room").replacementRoomId,
  ).toBeNull();
  expect(
    strategy.resolveRoom("male", "male", null).removeSourceAssignment,
  ).toBe(false);
});

test("does not assign diet when accommodationType is personal", () => {
  const candidate = input();
  candidate.source.accommodationType = "personal";
  candidate.source.diet = null;
  const result = strategy.createRegistration(candidate);
  expect(result.diet).toBeNull();
});
