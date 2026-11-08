import assert from "node:assert/strict";
import test from "node:test";
import {
  declaredTransportPayment,
  payerSummary,
} from "../src/ui/components/accommodation/labels.ts";

test("one answer for everything covers the transport", () => {
  assert.equal(
    declaredTransportPayment({ all: { payerType: "self", transactionType: "cash" } }),
    "Сам ще платя · В брой",
  );
});

test("separate answers: only the transport one shows", () => {
  assert.equal(
    declaredTransportPayment({
      accommodation: { payerType: "company", transactionType: "bank-transfer" },
      transport: { payerType: "self", transactionType: "cash" },
    }),
    "Сам ще платя · В брой",
  );
});

test("an accommodation-only answer says nothing about the transport", () => {
  assert.equal(
    declaredTransportPayment({ accommodation: { payerType: "self", transactionType: "cash" } }),
    "—",
  );
});

test("no answers at all", () => {
  assert.equal(declaredTransportPayment(null), "—");
  assert.equal(declaredTransportPayment({ all: null, transport: null }), "—");
});

test("who pays alone when how was not asked, a grant with its source", () => {
  assert.equal(declaredTransportPayment({ transport: { payerType: "school" } }), "Училището");
  assert.equal(
    declaredTransportPayment({ transport: { payerType: "grant", grantSource: "Община" } }),
    "Стипендия (Община)",
  );
});

test("payerSummary still labels the separate answers", () => {
  assert.equal(
    payerSummary({
      accommodation: { payerType: "school" },
      transport: { payerType: "grant", grantSource: "Община" },
    }),
    "Настаняване: Училището; Транспорт: Стипендия (Община)",
  );
});
