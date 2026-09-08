import type {
  ArrivalStatus,
  PaymentStatus,
  TransportationType,
} from "@/core/entities/accommodation";
import {
  ACCOMMODATION_LABELS,
  type AccommodationType,
  type BenefactorType,
  type Diet,
  type TshirtSize,
} from "@/core/entities/registration";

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

export const PAYER_LABELS: Record<string, string> = {
  self: "Сам ще платя",
  school: "Училището",
  company: "Фирма",
  grant: 'Стипендия'
};

export function payerLabel(value: string): string {
  return PAYER_LABELS[value] ?? '-';
}

export const TRANSACTION_LABELS: Record<string, string> = {
  cash: "В брой",
  'bank-transfer': "По банков път"
};

export function transactionLabel(value: string): string {
  return TRANSACTION_LABELS[value] ?? '-';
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

/**
 * `participant.gender` is the OIDC `gender` claim, passed through by Logto
 * unmodified — NOT verified against local data (Task 11 finding #4/#6): every
 * row in the local seed has `participant: null` (no Logto directory lookup),
 * so only "male"/"female" have ever actually been observed rendered, in a
 * live event, not this seed. Anything else (a value the claim carries that
 * isn't one of these two, or absent) falls through to the raw value or `—`.
 */
export const GENDER_LABELS: Record<string, string> = {
  male: "Мъж",
  female: "Жена",
};

/** `null`/unset renders as the legacy placeholder; an unrecognized non-null
 * value renders as-is rather than silently as `—`, since that would hide a
 * genuine (if unexpected) claim value from an operator auditing the data. */
export function genderLabel(value: string | null): string {
  if (value === null) return "—";
  return GENDER_LABELS[value] ?? value;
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

/**
 * Staff-facing diet labels for the participant card/edit sheet (Task 19) —
 * deliberately distinct wording from the participant-facing `DIET_LABELS` in
 * core/entities/registration.ts (that one says "Всеяден"/"Вегетарианско";
 * legacy's own staff-facing card used this shorter phrasing).
 */
export const DIET_LABELS: Record<Diet, string> = {
  omnivore: "Месоядец",
  no_pork: "Без свинско",
  vegetarian: "Вегетарианец",
};

/** T-shirt size, passed through uppercased (xs -> XS … xxl -> XXL). */
export const TSHIRT_LABELS: Record<TshirtSize, string> = {
  xs: "XS",
  s: "S",
  m: "M",
  l: "L",
  xl: "XL",
  xxl: "XXL",
};

/**
 * Staff-facing "who pays" labels for the participant card/edit sheet —
 * deliberately distinct wording from the participant-facing `BENEFACTOR_LABELS`
 * in core/entities/registration.ts (that one says "Лично"/"Няма" etc.).
 */
export const BENEFACTOR_LABELS: Record<BenefactorType, string> = {
  personal: "Аз / родителите ми",
  school: "Училището",
  organization: "Организация",
  none: "Без",
};

/**
 * Staff-facing accommodation-type labels for the participant card/edit sheet —
 * distinct wording from `ACCOMMODATION_LABELS` (core/entities/registration.ts),
 * which this module's own `accommodationLabel()` above already uses for the
 * Всички данни НАСТАНЯВАНЕ column ("Собствено"/"Организирано (хотел)").
 */
export const ACCOMMODATION_TYPE_LABELS: Record<AccommodationType, string> = {
  personal: "БЕЗ настаняване",
  organized: "Настаняване",
};

/** Legacy's empty-value placeholder, for any field with no bespoke formatter above. */
export function dash(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}
