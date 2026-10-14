import { z } from "zod";
import type { Payment, PaymentInfo } from "@/core/entities";

export const PAYMENT_SECTIONS = ["all", "accommodation", "transport"] as const;
export type PaymentSection = (typeof PAYMENT_SECTIONS)[number];

export const paymentInfoValuesSchema = z.object({
  payerType: z.string(),
  transactionType: z.string(),
  grantSource: z.string(),
  eik: z.string(),
  name: z.string(),
  vat: z.string(),
  mol: z.string(),
  address: z.string(),
});
export type PaymentInfoValues = z.infer<typeof paymentInfoValuesSchema>;

export const paymentValuesSchema = z.object({
  all: paymentInfoValuesSchema.optional(),
  accommodation: paymentInfoValuesSchema.optional(),
  transport: paymentInfoValuesSchema.optional(),
});
export type PaymentValues = z.infer<typeof paymentValuesSchema>;

/**
 * The same visibility rules as the register form (`registerForm.ts`): a grant
 * carries only its source, a school paying for a student needs nothing more,
 * everyone else picks a method, and anyone but `self` gets an invoice.
 */
export function visibleFields(payerType: string, isStudent: boolean) {
  const schoolForStudent = payerType === "school" && isStudent;
  return {
    transactionType: payerType !== "" && payerType !== "grant" && !schoolForStudent,
    grantSource: payerType === "grant",
    invoice:
      payerType !== "" &&
      payerType !== "self" &&
      payerType !== "grant" &&
      !schoolForStudent,
  };
}

function toInfoValues(info: PaymentInfo): PaymentInfoValues {
  const invoice = info.invoiceDetails;
  return {
    payerType: info.payerType ?? "",
    transactionType: info.transactionType ?? "",
    grantSource: info.grantSource ?? "",
    eik: invoice?.eik ?? "",
    name: invoice?.name ?? "",
    vat: invoice?.vat ?? "",
    mol: invoice?.mol ?? "",
    address: invoice?.address ?? "",
  };
}

/** Only the sections the participant answered are editable. */
export function toPaymentValues(payment: Payment | null | undefined): PaymentValues {
  const values: PaymentValues = {};
  for (const section of PAYMENT_SECTIONS) {
    const info = payment?.[section];
    if (info) values[section] = toInfoValues(info);
  }
  return values;
}

const orNull = (value: string) => value.trim() || null;

function toInfo(v: PaymentInfoValues, isStudent: boolean): PaymentInfo {
  const visible = visibleFields(v.payerType, isStudent);
  return {
    payerType: (v.payerType || null) as PaymentInfo["payerType"],
    grantSource: visible.grantSource ? orNull(v.grantSource) : null,
    transactionType: visible.transactionType
      ? ((v.transactionType || null) as PaymentInfo["transactionType"])
      : null,
    invoiceDetails: visible.invoice
      ? {
          eik: orNull(v.eik),
          name: orNull(v.name),
          vat: orNull(v.vat),
          mol: orNull(v.mol),
          address: orNull(v.address),
        }
      : null,
  };
}

/**
 * Rebuilds `registration.payment` from the edited sections, keeping the
 * unified-vs-separate shape the participant chose. `undefined` when they
 * answered nothing, so the PATCH leaves the column untouched.
 */
export function toPaymentPayload(
  values: PaymentValues,
  isStudent: boolean,
): Payment | undefined {
  const sections = PAYMENT_SECTIONS.filter((section) => values[section]);
  if (sections.length === 0) return undefined;
  return Object.fromEntries(
    sections.map((section) => [section, toInfo(values[section]!, isStudent)]),
  );
}
