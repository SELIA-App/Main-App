import { z } from "zod";
import { baseEntitySchema } from "../base";
import type { Permission } from "../../permissions";

/**
 * How a participant settled a fee. Mirrors the legacy dropdown; `null` on a
 * column means "not set" (the legacy "Изберете статус"). `paid_outbound` /
 * `paid_return` are only meaningful for transport (a one-way traveller).
 */
export const paymentStatusSchema = z.enum([
  "cash",
  "cash_invoice",
  "bank_transfer",
  "proforma",
  "scholarship",
  "paid_outbound",
  "paid_return",
]);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

/**
 * How a participant settled their accommodation and transport fees, as recorded
 * by whoever collected them. Transport has two independent parts, as in the
 * legacy system: paid in advance (recorded by the accommodation desks) and paid
 * on the bus (recorded by the coach's escort).
 *
 * This is **finance state, not accommodation state**. It lives in the
 * accommodation module only because the bus and hotel views cannot function
 * without it (see docs/accommodation-phase0.md Q21); it is kept in its own table
 * so it can be extracted wholesale if a finance domain ever appears.
 */
export const participantPaymentDataSchema = z.object({
  eventId: z.uuid(),
  registrationId: z.uuid(),
  accommodationStatus: paymentStatusSchema.nullable(),
  /** Transport paid in advance (legacy `transport_payment_type`). */
  transportAdvanceStatus: paymentStatusSchema.nullable(),
  /** Transport paid on the bus (legacy `transport_pay_information`). */
  transportOnBusStatus: paymentStatusSchema.nullable(),
  /** Logto subject of the staff member who last recorded a payment. */
  recordedBy: z.string().nullable(),
});
export type ParticipantPaymentData = z.infer<
  typeof participantPaymentDataSchema
>;

export const participantPaymentSchema = baseEntitySchema.merge(
  participantPaymentDataSchema,
);
export type ParticipantPayment = z.infer<typeof participantPaymentSchema>;

export const upsertParticipantPaymentInputSchema = z.object({
  eventId: z.uuid(),
  registrationId: z.uuid(),
  accommodationStatus: paymentStatusSchema.nullish(),
  transportAdvanceStatus: paymentStatusSchema.nullish(),
  transportOnBusStatus: paymentStatusSchema.nullish(),
  recordedBy: z.string().nullish(),
});
export type UpsertParticipantPaymentInput = z.infer<
  typeof upsertParticipantPaymentInputSchema
>;

/** One-way fares: a coach ticket can be half paid, a hotel stay can't. */
export const TRANSPORT_ONLY_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  "paid_outbound",
  "paid_return",
];

/**
 * Record a payment. Every field is optional so a view sets just the one it
 * owns (the bus sets transport paid on the bus; the desks set accommodation and
 * transport paid in advance); an explicit `null` clears it back to "not set".
 * Each field has its own permissions (`PAYMENT_FIELD_PERMISSIONS`).
 */
export const setParticipantPaymentBodySchema = z.object({
  accommodationStatus: paymentStatusSchema
    .refine(
      (status) => !TRANSPORT_ONLY_PAYMENT_STATUSES.includes(status),
      "„Платил отиване“ и „Платил връщане“ важат само за транспорта",
    )
    .nullish(),
  transportAdvanceStatus: paymentStatusSchema.nullish(),
  transportOnBusStatus: paymentStatusSchema.nullish(),
});
export type SetParticipantPaymentBody = z.infer<
  typeof setParticipantPaymentBodySchema
>;

/**
 * Who may write each payment field (plan §4): the accommodation desks record
 * accommodation and transport paid in advance; logistics records transport paid
 * on the bus (an escort only for their own coach's passengers).
 */
export const PAYMENT_FIELD_PERMISSIONS: Record<
  keyof SetParticipantPaymentBody,
  Permission[]
> = {
  accommodationStatus: [
    "accommodation:admin",
    "accommodation:rooms",
    "accommodation:arrivals",
  ],
  transportAdvanceStatus: [
    "accommodation:admin",
    "accommodation:rooms",
    "accommodation:arrivals",
  ],
  transportOnBusStatus: ["logistics:admin", "logistics:boarding"],
};
