import { describe, expect, test } from "bun:test";
import {
  adminCancelRegistrationSchema,
  cancelMyRegistrationSchema,
  registrationFormSchema,
} from "../../src/core";

const studentRegistration = {
  participationRole: "student",
  categoryId: "00000000-0000-4000-8000-000000000001",
  subcategoryId: "00000000-0000-4000-8000-000000000002",
  grade: 10,
  schoolId: "00000000-0000-4000-8000-000000000003",
  region: "София-град",
  settlement: "София",
  tshirtSize: "m",
  tshirtGender: "female",
  guardianType: "standalone",
  parentName: "Мария Иванова",
  parentPhoneNumber: "0881234567",
  transportationType: "personal",
  accommodationType: "personal",
};

const completeRegistration = (participationRole: string) => ({
  participationRole,
  region: "София-град",
  settlement: "София",
  tshirtSize: "m",
  tshirtGender: "female",
  transportationType: "personal",
  accommodationType: "personal",
  schoolId: "00000000-0000-4000-8000-000000000003",
});

describe("registration required-field validation", () => {
  test.each([
    "student",
    "teacher",
    "director",
    "parent",
    "chaperone",
    "driver",
  ])("rejects an incomplete %s registration", (participationRole) => {
    expect(
      registrationFormSchema.safeParse({ participationRole }).success,
    ).toBe(false);
  });

  test.each(["teacher", "director", "parent", "chaperone", "driver"])(
    "accepts a complete %s registration",
    (participationRole) => {
      expect(
        registrationFormSchema.safeParse(
          completeRegistration(participationRole),
        ).success,
      ).toBe(true);
    },
  );

  test.each(["student", "teacher", "director", "parent", "chaperone", "driver"])(
    "requires a school for a %s",
    (participationRole) => {
      const input = {
        ...(participationRole === "student"
          ? studentRegistration
          : completeRegistration(participationRole)),
      } as Record<string, unknown>;
      delete input.schoolId;
      const result = registrationFormSchema.safeParse(input);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path)).toContainEqual([
          "schoolId",
        ]);
      }
    },
  );

  test("requires all student-specific fields", () => {
    for (const field of [
      "categoryId",
      "subcategoryId",
      "grade",
      "schoolId",
      "guardianType",
      "parentName",
      "parentPhoneNumber",
    ] as const) {
      const input = { ...studentRegistration } as Record<string, unknown>;
      delete input[field];
      expect(registrationFormSchema.safeParse(input).success).toBe(false);
    }
  });

  test("requires guardian contact details for a teacher or other guardian", () => {
    for (const guardianType of ["teacher", "other"] as const) {
      const result = registrationFormSchema.safeParse({
        ...studentRegistration,
        guardianType,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path)).toEqual(
          expect.arrayContaining([
            ["guardianName"],
            ["guardianPhoneNumber"],
          ]),
        );
      }
    }
  });

  test("requires diet and payment details for organized services", () => {
    const result = registrationFormSchema.safeParse({
      ...completeRegistration("parent"),
      accommodationType: "organized",
      transportationType: "organized_sofia",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path)).toEqual(
        expect.arrayContaining([["diet"], ["payment"]]),
      );
    }
  });
});

describe("registration cancellation reason validation", () => {
  test("accepts a meaningful Cyrillic reason from 3 to 512 characters", () => {
    expect(
      cancelMyRegistrationSchema.safeParse({
        reason: "Не мога да присъствам поради важни лични причини.",
      }).success,
    ).toBe(true);
    expect(
      cancelMyRegistrationSchema.safeParse({ reason: "А".repeat(512) }).success,
    ).toBe(true);
  });

  test("rejects blank, too short, too long, or Latin reasons", () => {
    for (const reason of [
      "   ",
      "АБ",
      "А".repeat(513),
      "Cannot attend",
      "123",
    ]) {
      expect(cancelMyRegistrationSchema.safeParse({ reason }).success).toBe(
        false,
      );
    }
  });

  test("allows an administrator to omit the reason but validates it when present", () => {
    expect(adminCancelRegistrationSchema.safeParse({}).success).toBe(true);
    expect(
      adminCancelRegistrationSchema.safeParse({ reason: "Не може да участва." })
        .success,
    ).toBe(true);
    expect(
      adminCancelRegistrationSchema.safeParse({ reason: "Reason" }).success,
    ).toBe(false);
    expect(
      adminCancelRegistrationSchema.safeParse({ reason: "   " }).success,
    ).toBe(false);
  });
});

describe("registration payment validation", () => {
  const companyPayment = {
    payerType: "company",
    transactionType: "cash",
    invoiceDetails: {
      eik: "123456789",
      name: "Фирма АД",
      address: "ул. Примерна 1",
      mol: "Иван Иванов",
    },
  };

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

  test("requires a scholarship source between 2 and 128 characters", () => {
    for (const [grantSource, valid] of [
      ["А", false],
      ["А".repeat(128), true],
      ["А".repeat(129), false],
    ] as const) {
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          payment: { all: { payerType: "grant", grantSource } },
        }).success,
      ).toBe(valid);
    }
  });

  test("accepts a scholarship source containing an apostrophe", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      payment: {
        all: { payerType: "grant", grantSource: "Ученик'ска програма" },
      },
    });

    expect(result.success).toBe(true);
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

  test("accepts complete company invoice details", () => {
    expect(
      registrationFormSchema.safeParse({
        ...studentRegistration,
        payment: { all: companyPayment },
      }).success,
    ).toBe(true);
  });

  test("requires a payment method and complete invoice details for a company", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      payment: {
        all: {
          payerType: "company",
          invoiceDetails: { eik: "", name: " ", address: "ул", mol: "А" },
        },
      },
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path)).toEqual(
        expect.arrayContaining([
          ["payment", "all", "transactionType"],
          ["payment", "all", "invoiceDetails", "eik"],
          ["payment", "all", "invoiceDetails", "name"],
          ["payment", "all", "invoiceDetails", "address"],
          ["payment", "all", "invoiceDetails", "mol"],
        ]),
      );
    }
  });

  test("accepts only 9- or 13-digit EIK values", () => {
    for (const [eik, valid] of [
      ["123456789", true],
      ["1234567890123", true],
      ["1234567890", false],
      ["123456789012", false],
      ["12345678901234", false],
    ] as const) {
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          payment: {
            all: {
              ...companyPayment,
              invoiceDetails: { ...companyPayment.invoiceDetails, eik },
            },
          },
        }).success,
      ).toBe(valid);
    }
  });

  test("rejects invalid invoice text fields", () => {
    for (const invoiceDetails of [
      { ...companyPayment.invoiceDetails, name: "А" },
      { ...companyPayment.invoiceDetails, address: "ул" },
      { ...companyPayment.invoiceDetails, mol: "А" },
      { ...companyPayment.invoiceDetails, name: "Company Ltd" },
      { ...companyPayment.invoiceDetails, address: "Street 1" },
      { ...companyPayment.invoiceDetails, mol: "John Doe" },
      { ...companyPayment.invoiceDetails, name: "А".repeat(129) },
      { ...companyPayment.invoiceDetails, address: "А".repeat(257) },
      { ...companyPayment.invoiceDetails, mol: "А".repeat(129) },
    ] as const) {
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          payment: { all: { ...companyPayment, invoiceDetails } },
        }).success,
      ).toBe(false);
    }
  });

  test("allows an empty VAT number but validates it when supplied", () => {
    for (const [vat, valid] of [
      ["", true],
      ["123456789", true],
      ["BG1234567890", true],
      ["BG12345678901", false],
      ["not-a-vat", false],
    ] as const) {
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          payment: {
            all: {
              ...companyPayment,
              invoiceDetails: { ...companyPayment.invoiceDetails, vat },
            },
          },
        }).success,
      ).toBe(valid);
    }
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

  test("accepts correctly placed hyphens and spaces in contact names", () => {
    const result = registrationFormSchema.safeParse({
      ...studentRegistration,
      parentName: "Анна-Мария Иванова",
      guardianName: "Иван Петров-Стоянов",
    });

    expect(result.success).toBe(true);
  });

  test("requires parent and guardian names to be between 2 and 128 characters", () => {
    for (const field of ["parentName", "guardianName"] as const) {
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          [field]: "А",
        }).success,
      ).toBe(false);
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          [field]: "АБ",
        }).success,
      ).toBe(true);
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          [field]: "А".repeat(128),
        }).success,
      ).toBe(true);
      expect(
        registrationFormSchema.safeParse({
          ...studentRegistration,
          [field]: "А".repeat(129),
        }).success,
      ).toBe(false);
    }
  });

  test("rejects blank contact names and values without two letters", () => {
    for (const field of ["parentName", "guardianName"] as const) {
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
          registrationFormSchema.safeParse({
            ...studentRegistration,
            [field]: value,
          }).success,
        ).toBe(false);
      }
    }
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
