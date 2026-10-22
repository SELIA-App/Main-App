import { describe, expect, test } from "bun:test";
import { setParticipantPaymentBodySchema } from "../../src/core";

describe("setParticipantPaymentBodySchema", () => {
  test("one-way fares are transport-only", () => {
    expect(
      setParticipantPaymentBodySchema.safeParse({ transportOnBusStatus: "paid_outbound" })
        .success,
    ).toBe(true);
    const result = setParticipantPaymentBodySchema.safeParse({
      accommodationStatus: "paid_return",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/само за транспорта/);
  });

  test("accommodation still takes every other status, and null", () => {
    for (const accommodationStatus of ["cash", "cash_invoice", "bank_transfer", null]) {
      expect(
        setParticipantPaymentBodySchema.safeParse({ accommodationStatus }).success,
      ).toBe(true);
    }
  });
});
