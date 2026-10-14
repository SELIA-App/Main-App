import assert from "node:assert/strict";
import test from "node:test";
import {
  toPaymentPayload,
  toPaymentValues,
} from "../src/ui/components/accommodation/paymentForm.ts";

const invoice = {
  eik: "123456789",
  name: "Фирма ООД",
  address: "София, ул. Първа 1",
  vat: null,
  mol: "Иван Иванов",
};

test("only the answered payment sections become editable", () => {
  const values = toPaymentValues({
    accommodation: { payerType: "self", transactionType: "cash" },
    transport: null,
  });
  assert.deepEqual(Object.keys(values), ["accommodation"]);
  assert.equal(values.accommodation.transactionType, "cash");
  assert.equal(values.accommodation.eik, "");
});

test("a participant without payment answers sends no payment", () => {
  assert.equal(toPaymentPayload(toPaymentValues(null), false), undefined);
});

test("round-trips a company invoice and keeps the unified shape", () => {
  const payment = {
    all: { payerType: "company", transactionType: "bank-transfer", invoiceDetails: invoice },
  };
  assert.deepEqual(toPaymentPayload(toPaymentValues(payment), false), {
    all: {
      payerType: "company",
      grantSource: null,
      transactionType: "bank-transfer",
      invoiceDetails: invoice,
    },
  });
});

test("switching to self drops the invoice details", () => {
  const values = toPaymentValues({
    accommodation: { payerType: "company", transactionType: "cash", invoiceDetails: invoice },
  });
  values.accommodation.payerType = "self";
  assert.deepEqual(toPaymentPayload(values, false), {
    accommodation: {
      payerType: "self",
      grantSource: null,
      transactionType: "cash",
      invoiceDetails: null,
    },
  });
});

test("a grant keeps only its trimmed source", () => {
  const values = toPaymentValues({ transport: { payerType: "grant", grantSource: " Община " } });
  values.transport.transactionType = "cash";
  assert.deepEqual(toPaymentPayload(values, true), {
    transport: {
      payerType: "grant",
      grantSource: "Община",
      transactionType: null,
      invoiceDetails: null,
    },
  });
});

test("a school paying for a student needs neither method nor invoice", () => {
  const values = toPaymentValues({ all: { payerType: "school", transactionType: "cash" } });
  assert.deepEqual(toPaymentPayload(values, true), {
    all: { payerType: "school", grantSource: null, transactionType: null, invoiceDetails: null },
  });
  // A teacher's school still gets invoiced.
  assert.equal(toPaymentPayload(values, false).all.transactionType, "cash");
});
