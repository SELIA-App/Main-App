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
