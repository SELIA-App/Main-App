import type {
  ArrivalStatus,
  PaymentStatus,
  TransportationType,
} from "@/core/entities/accommodation";
import { ACCOMMODATION_LABELS, type AccommodationType } from "@/core/entities/registration";

export const ARRIVAL_STATUS_LABELS: Record<ArrivalStatus, string> = {
  not_boarded: "Не е качен",
  boarded: "Качен",
  arrived: "Дошъл",
  not_coming: "Няма да дойде",
};

/** Row tint per status, matching legacy: green arrived, amber boarded. */
export const ARRIVAL_ROW_TINT: Record<ArrivalStatus, string> = {
  arrived: "bg-success/10",
  boarded: "bg-warning/10",
  not_boarded: "",
  not_coming: "",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  cash: "Платил кеш",
  cash_invoice: "Платил кеш (фактура)",
  bank_transfer: "Банков път",
  proforma: "Проформа фактура",
  scholarship: "Стипендия",
  paid_outbound: "Платил отиване",
  paid_return: "Платил връщане",
};

/** `null` renders as the legacy placeholder. */
export const PAYMENT_UNSET_LABEL = "Изберете статус";

export function paymentLabel(value: PaymentStatus | null): string {
  return value === null ? PAYMENT_UNSET_LABEL : PAYMENT_STATUS_LABELS[value];
}

export const TRANSPORT_LABELS: Record<TransportationType, string> = {
  personal: "Собствен транспорт",
  organized_sofia: "Маршрут 1",
  organized_plovdiv: "Маршрут 2",
};

/**
 * Participation roles. `Шофьор на групата` exists in the legacy data but NOT in
 * this API's enum (spec §7 gap 4) — no `driver` key here on purpose.
 */
export const ROLE_LABELS: Record<string, string> = {
  student: "Ученик",
  teacher: "Учител",
  director: "Директор",
  parent: "Родител",
  chaperone: "Придружител",
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

function isAccommodationType(value: string): value is AccommodationType {
  return value === "personal" || value === "organized";
}

/**
 * `registration.accommodationType` — the ONLY field that distinguishes "wants
 * no accommodation" from "not yet placed" once `hotel === null` (spec §4.2):
 * `personal` means the former, `null`/anything else (group simply unplaced)
 * renders as `—`. `OperationalParticipantDto.registration.accommodationType`
 * is typed `string | null` on the wire DTO (Task 1's deliberate widening), so
 * this narrows before indexing `ACCOMMODATION_LABELS`.
 */
export function accommodationLabel(value: string | null): string {
  return value !== null && isAccommodationType(value)
    ? ACCOMMODATION_LABELS[value]
    : "—";
}
