import type {
  ArrivalStatus,
  CallStatus,
  PaymentField,
  PaymentStatus,
  TransportationType,
} from "@/core/entities/accommodation";
import {
  ACCOMMODATION_LABELS,
  type AccommodationType,
  type BenefactorType,
  type Diet,
  type TshirtSize,
} from "../../../core/entities/registration.ts";

export const ARRIVAL_STATUS_LABELS: Record<ArrivalStatus, string> = {
  not_boarded: "Не е качен",
  boarded: "Качен",
  arrived: "Дошъл",
  not_coming: "Няма да дойде",
};

/** Legacy "СТАТУС НА ОБАЖДАНЕ" wording (the round toggle's tooltip). */
export const CALL_STATUS_LABELS: Record<CallStatus, string> = {
  not_called: "Не е звъняно",
  call_again: "Прозвънян, но трябва още веднъж",
  called: "Прозвънян",
};

/** The status in the small print under the toggle on a phone. */
export const CALL_STATUS_SHORT_LABELS: Record<CallStatus, string> = {
  not_called: "Не е звъняно",
  call_again: "Звънни пак",
  called: "Прозвънян",
};

const BUS_CALL_EXPLANATIONS: Record<CallStatus, { now: string; next: string }> = {
  not_called: {
    now: "На пътника още не е звъняно за автобуса.",
    next: "С едно натискане става жълто: звъняно е, но трябва още веднъж.",
  },
  call_again: {
    now: "На пътника е звъняно, но трябва да му се звънне още веднъж.",
    next: "С едно натискане става зелено: прозвънян.",
  },
  called: {
    now: "Пътникът е прозвънян за автобуса.",
    next: "С едно натискане става червено: не е звъняно.",
  },
};

/** What the boarding call toggle means, for who holds it on a phone. */
export function busCallExplanation(status: CallStatus, canChange: boolean): string {
  const { now, next } = BUS_CALL_EXPLANATIONS[status];
  return canChange ? `${now} ${next}` : now;
}

/** Legacy's red / yellow / green round toggle. */
export const CALL_STATUS_TONE: Record<CallStatus, string> = {
  not_called: "bg-destructive text-destructive-foreground",
  call_again: "bg-warning text-warning-foreground",
  called: "bg-success text-success-foreground",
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

/** One-way fares: only meaningful for transport, never for accommodation. */
export const TRANSPORT_ONLY_PAYMENT_STATUSES: readonly PaymentStatus[] = [
  "paid_outbound",
  "paid_return",
];

/** The statuses that apply to one payment field, in label order. */
export function paymentStatusesFor(
  field: PaymentField,
): PaymentStatus[] {
  const all = Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[];
  return field === "accommodationStatus"
    ? all.filter((s) => !TRANSPORT_ONLY_PAYMENT_STATUSES.includes(s))
    : all;
}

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

type PaymentInfoLike = {
  payerType?: string | null;
  grantSource?: string | null;
  transactionType?: string | null;
  invoiceDetails?: {
    eik?: string | null;
    name?: string | null;
    address?: string | null;
    vat?: string | null;
    mol?: string | null;
  } | null;
} | null | undefined;

type PaymentLike = {
  all?: PaymentInfoLike;
  accommodation?: PaymentInfoLike;
  transport?: PaymentInfoLike;
} | null | undefined;

/** Who pays, a grant with its source in parens; `null` when not answered. */
function payerOf(info: PaymentInfoLike): string | null {
  if (!info?.payerType) return null;
  const label = payerLabel(info.payerType);
  return info.payerType === "grant" && info.grantSource
    ? `${label} (${info.grantSource})`
    : label;
}

/**
 * "Кой плаща" for staff screens, from `registration.payment`. The register
 * form stores either one `all` answer or separate `accommodation`/`transport`
 * answers, so this renders `all` alone, or both halves labelled when they
 * were answered separately. A grant carries its source in parens. `—` when
 * nothing was answered.
 */
export function payerSummary(payment: PaymentLike): string {
  const all = payerOf(payment?.all);
  if (all) return all;
  const parts = [
    ["Настаняване", payerOf(payment?.accommodation)],
    ["Транспорт", payerOf(payment?.transport)],
  ].filter((entry): entry is [string, string] => entry[1] !== null);
  return parts.length > 0
    ? parts.map(([what, who]) => `${what}: ${who}`).join("; ")
    : "—";
}

/**
 * How the participant said at registration the transport would be paid: who
 * and, when answered, how. The `all` answer covers transport too; a separate
 * accommodation answer says nothing about it. `—` when nothing was answered.
 */
export function declaredTransportPayment(payment: PaymentLike): string {
  const info = payment?.all?.payerType ? payment.all : payment?.transport;
  const payer = payerOf(info);
  if (!payer) return "—";
  return info?.transactionType
    ? `${payer} · ${transactionLabel(info.transactionType)}`
    : payer;
}

export type InvoiceDetails = {
  eik: string | null;
  name: string | null;
  address: string | null;
  vat: string | null;
  mol: string | null;
};

function invoiceOf(info: PaymentInfoLike): InvoiceDetails | null {
  const d = info?.invoiceDetails;
  if (!d || !(d.eik || d.name || d.address || d.vat || d.mol)) return null;
  return {
    eik: d.eik ?? null,
    name: d.name ?? null,
    address: d.address ?? null,
    vat: d.vat ?? null,
    mol: d.mol ?? null,
  };
}

/**
 * The invoice details for each service, from `registration.payment`. The
 * register form stores either one `all` answer (`shared`: the same details
 * cover accommodation and transport) or separate `accommodation`/`transport`
 * answers, each with its own details — possibly two different companies. A
 * service is `null` when no invoice was requested for it.
 */
export function invoicesOf(payment: PaymentLike): {
  shared: boolean;
  accommodation: InvoiceDetails | null;
  transport: InvoiceDetails | null;
} {
  if (payment?.all?.payerType) {
    const all = invoiceOf(payment.all);
    return { shared: true, accommodation: all, transport: all };
  }
  return {
    shared: false,
    accommodation: invoiceOf(payment?.accommodation),
    transport: invoiceOf(payment?.transport),
  };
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
  organized_sofia: "Организиран от София",
  organized_plovdiv: "Организиран от Пловдив",
};

/**
 * Participation roles, including legacy's `Шофьор на групата` (`driver`) —
 * its own entry everywhere roles are listed (person-type filter, group-card
 * adult lines), as legacy had it, never folded into "accompanying adults".
 */
export const ROLE_LABELS: Record<string, string> = {
  student: "Ученик",
  teacher: "Учител",
  director: "Директор",
  parent: "Родител",
  chaperone: "Придружител",
  driver: "Шофьор на групата",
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

/** The two kinds of stay, as the НАСТАНЯВАНЕ select and the participant card name them. */
export const ACCOMMODATION_KIND_LABELS: Record<AccommodationType, string> = {
  personal: "Собствено",
  organized: "Организирано",
};

/** Organised accommodation whose travel group is not in a hotel yet. */
export const AWAITING_PLACEMENT_LABEL = "Очаква разпределение";

/**
 * Organised accommodation and no hotel yet. The hotel comes from the travel
 * group, so it alone cannot tell this apart from own accommodation.
 */
export function isAwaitingPlacement(
  accommodationType: string | null,
  hotel: { name: string } | null,
): boolean {
  return accommodationType === "organized" && hotel === null;
}

/**
 * Where a participant stays, in one cell: `Собствено`, the hotel's name, or
 * `Очаква разпределение`. Own accommodation wins over the group's hotel —
 * such a participant takes no bed from us.
 */
export function placementLabel(
  accommodationType: string | null,
  hotel: { name: string } | null,
): string {
  if (accommodationType === "personal") return ACCOMMODATION_KIND_LABELS.personal;
  if (accommodationType === "organized") return hotel?.name ?? AWAITING_PLACEMENT_LABEL;
  return "—";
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
