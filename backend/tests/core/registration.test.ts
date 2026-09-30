import { describe, expect, test } from "bun:test";
import { registrationFormSchema } from "../../src/core";

const studentRegistration = {
  participationRole: "student",
  categoryId: "00000000-0000-4000-8000-000000000001",
  subcategoryId: "00000000-0000-4000-8000-000000000002",
};

describe("registration payment validation", () => {
  test("accepts a scholarship payment with its source", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      payment: {
        all: {
          payerType: "grant",
          grantSource: "Национална програма",
        },
      },
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.payment?.all?.grantSource).toBe(
        "Национална програма",
      );
    }
  });

  test("rejects a scholarship payment without its source", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      payment: { all: { payerType: "grant" } },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual([
        "payment",
        "all",
        "grantSource",
      ]);
    }
  });

  test("rejects a scholarship source containing only whitespace", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      payment: {
        transport: { payerType: "grant", grantSource: "   " },
      },
    });

    expect(result.success).toBe(false);
  });

  test("rejects a scholarship source written in Latin characters", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      payment: {
        all: { payerType: "grant", grantSource: "National program" },
      },
    });

    expect(result.success).toBe(false);
  });

  test("does not require a scholarship source for other payer types", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      payment: { all: { payerType: "self", transactionType: "cash" } },
    });

    expect(result.success).toBe(true);
  });
});

describe("registration contact validation", () => {
  test("accepts Cyrillic names and Bulgarian mobile phone numbers", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      parentName: "Мария Иванова",
      parentPhoneNumber: "0981234567",
      guardianName: "Иван Петров",
      guardianPhoneNumber: "0881234567",
    });

    expect(result.success).toBe(true);
  });

  test("accepts apostrophes in parent and guardian names", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      parentName: "О'Донъл",
      guardianName: "Д'Артанян",
    });

    expect(result.success).toBe(true);
  });

  test("rejects parent and guardian names written in Latin characters", () => {
    for (const contact of [
      { parentName: "Maria Ivanova" },
      { guardianName: "Ivan Petrov" },
    ]) {
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          ...contact,
        }).success,
      ).toBe(false);
    }
  });

  test("rejects parent and guardian phone numbers outside the 08 and 098 formats", () => {
    for (const contact of [
      { parentPhoneNumber: "+359881234567" },
      { guardianPhoneNumber: "088123456" },
    ]) {
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          ...contact,
        }).success,
      ).toBe(false);
    }
  });
});
