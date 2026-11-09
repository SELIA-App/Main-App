function middleInitial(name: string | null | undefined): string {
  const initial = Array.from(name?.trim() ?? "")[0];
  return initial ? `${initial}.` : "";
}

import type {
  AccommodationType,
  Diet,
  PaymentStatus,
  GuardianType,
  ParticipantProfile,
  ParticipationRole,
  Registration,
  RegistrationStatus,
  TransportationType,
} from "../../core";
import type { School } from "../../core/entities/school";
import type { OperationalParticipant } from "../accommodation/viewFns";
import type { ExportColumn, ExportDefinition } from "./export-definition";

export interface ParticipantExportRow {
  registration: Registration;
  participant: ParticipantProfile | null;
  school: School | null;
  categoryName: string | null;
  subcategoryName: string | null;
  /** Names of the additional categories, in the order they were added. */
  additionalCategoryNames: string[];
  /** Hotel, room, coach, presence and payments; null when not in the view. */
  operational: OperationalParticipant | null;
  /** The transport answers, "question: answer" joined. */
  transportAnswers: string;
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  cash: "Платил кеш",
  cash_invoice: "Платил кеш (фактура)",
  bank_transfer: "Банков път",
  proforma: "Проформа фактура",
  scholarship: "Стипендия",
  paid_outbound: "Платил отиване",
  paid_return: "Платил връщане",
};

const paymentLabel = (status: PaymentStatus | null | undefined): string =>
  status ? PAYMENT_STATUS_LABELS[status] : "";

const yesNo = (value: unknown): string => (value ? "Да" : "Не");

export const ROLE_LABELS: Record<ParticipationRole, string> = {
  student: "Ученик",
  teacher: "Учител",
  director: "Директор",
  parent: "Родител",
  chaperone: "Придружител",
  driver: "Шофьор на групата",
};

export const STATUS_LABELS: Record<RegistrationStatus, string> = {
  confirmed: "Потвърден",
  waitlisted: "В списък на чакащи",
  cancelled_by_participant: "Отказана от участника",
  cancelled_by_admin: "Отказана от администратора",
};

export const DIET_LABELS: Record<Diet, string> = {
  omnivore: "Стандартно",
  no_pork: "Без свинско",
  vegetarian: "Вегетарианско",
};

export const GUARDIAN_TYPE_LABELS: Record<GuardianType, string> = {
  standalone: "Самостоятелно",
  teacher: "Учител",
  parent: "Родител",
  other: "Друг придружител",
};

export const TRANSPORT_LABELS: Record<TransportationType, string> = {
  personal: "Самостоятелен",
  organized_sofia: "Организиран (София)",
  organized_plovdiv: "Организиран (Пловдив)",
};

export const ACCOMMODATION_LABELS: Record<AccommodationType, string> = {
  personal: "Самостоятелно",
  organized: "Организирано",
};

function getFullName(row: ParticipantExportRow): string {
  const p = row.participant;
  if (p?.name && p.name.trim().length > 0) return p.name.trim();
  const parts = [p?.givenName, p?.middleName, p?.familyName]
    .filter(Boolean)
    .map((s) => s!.trim());
  if (parts.length > 0) return parts.join(" ");
  return p?.username || row.registration.logtoSubject;
}

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return String(d);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type CompanyInvoiceField = "eik" | "name" | "address" | "vat" | "mol";
type CompanyPaymentKey = "accommodation" | "transport";

/**
 * Resolve one service's invoice details. A shared `all` answer applies to both
 * services, while split payments retain their accommodation/transport owner.
 * Teachers enter their school's invoice details, while student school payments
 * intentionally remain excluded from these columns.
 */
function getCompanyInvoiceValue(
  registration: Registration,
  paymentKey: CompanyPaymentKey,
  field: CompanyInvoiceField,
): string {
  const payment = registration.payment?.[paymentKey] ?? registration.payment?.all;
  const exportsInvoice =
    payment?.payerType === "company" ||
    (payment?.payerType === "school" &&
      registration.participationRole === "teacher");
  if (!exportsInvoice) return "";

  return payment.invoiceDetails?.[field]?.trim() ?? "";
}

export const participantExportColumns: ExportColumn<ParticipantExportRow>[] = [
  // 1. Идентичност & Име
  {
    id: "code",
    label: "Код",
    group: "identity",
    width: 12,
    defaultSelected: true,
    getValue: (r) => r.registration.code,
  },
  {
    id: "name",
    label: "Трите имена",
    group: "identity",
    width: 26,
    defaultSelected: true,
    getValue: getFullName,
  },
  {
    id: "nameWithMiddleInitial",
    label: "Трите имена със съкратено бащино",
    group: "identity",
    width: 26,
    defaultSelected: false,
    getValue: (r) => [r.participant?.givenName, middleInitial(r.participant?.middleName), r.participant?.familyName].filter(Boolean).join(" ") || getFullName(r),
  },
  {
    id: "middleInitial",
    label: "Съкратено бащино име",
    group: "identity",
    width: 16,
    defaultSelected: false,
    getValue: (r) => middleInitial(r.participant?.middleName),
  },
  {
    id: "givenName",
    label: "Собствено име",
    group: "identity",
    width: 16,
    defaultSelected: false,
    getValue: (r) => r.participant?.givenName ?? "",
  },
  {
    id: "middleName",
    label: "Бащино име",
    group: "identity",
    width: 16,
    defaultSelected: false,
    getValue: (r) => r.participant?.middleName ?? "",
  },
  {
    id: "familyName",
    label: "Фамилно име",
    group: "identity",
    width: 18,
    defaultSelected: false,
    getValue: (r) => r.participant?.familyName ?? "",
  },
  {
    id: "gender",
    label: "Пол",
    group: "identity",
    width: 12,
    defaultSelected: false,
    getValue: (r) =>
      r.participant?.gender === "male"
        ? "Мъж"
        : r.participant?.gender === "female"
          ? "Жена"
          : (r.participant?.gender ?? ""),
  },
  {
    id: "birthdate",
    label: "Дата на раждане",
    group: "identity",
    width: 16,
    defaultSelected: false,
    getValue: (r) => r.participant?.birthdate ?? "",
  },

  // 2. Контакти
  {
    id: "email",
    label: "Имейл",
    group: "contact",
    width: 26,
    defaultSelected: true,
    getValue: (r) => r.participant?.email ?? "",
  },
  {
    id: "phone",
    label: "Телефон",
    group: "contact",
    width: 18,
    defaultSelected: true,
    getValue: (r) => r.participant?.phone ?? "",
  },
  {
    id: "githubUsername",
    label: "GitHub",
    group: "contact",
    width: 16,
    defaultSelected: false,
    getValue: (r) => r.participant?.githubUsername ?? "",
  },
  {
    id: "discordId",
    label: "Discord",
    group: "contact",
    width: 16,
    defaultSelected: false,
    getValue: (r) => r.participant?.discordId ?? "",
  },

  // 3. Училище & Клас
  {
    id: "participationRole",
    label: "Роля",
    group: "academic",
    width: 16,
    defaultSelected: true,
    getValue: (r) =>
      ROLE_LABELS[r.registration.participationRole] ??
      r.registration.participationRole,
  },
  {
    id: "schoolFullName",
    label: "Училище (пълно име)",
    group: "academic",
    width: 36,
    defaultSelected: true,
    getValue: (r) => r.school?.fullName ?? "",
  },
  {
    id: "schoolShortName",
    label: "Училище (кратко)",
    group: "academic",
    width: 22,
    defaultSelected: false,
    getValue: (r) => r.school?.shortName ?? r.school?.fullName ?? "",
  },
  {
    id: "settlement",
    label: "Населено място",
    group: "academic",
    width: 18,
    defaultSelected: true,
    getValue: (r) => r.registration.settlement ?? r.school?.settlement ?? "",
  },
  {
    id: "region",
    label: "Област",
    group: "academic",
    width: 16,
    defaultSelected: false,
    getValue: (r) => r.registration.region ?? r.school?.region ?? "",
  },
  {
    id: "grade",
    label: "Клас",
    group: "academic",
    width: 12,
    defaultSelected: true,
    getValue: (r) =>
      r.registration.grade != null ? `${r.registration.grade} клас` : "",
  },

  // 4. Състезание
  {
    id: "categoryName",
    label: "Категория",
    group: "competition",
    width: 24,
    defaultSelected: true,
    getValue: (r) => r.categoryName ?? "",
  },
  {
    id: "subcategoryName",
    label: "Възрастова група / Подкатегория",
    group: "competition",
    width: 24,
    defaultSelected: true,
    getValue: (r) => r.subcategoryName ?? "",
  },
  {
    id: "additionalCategories",
    label: "Допълнителни категории",
    group: "competition",
    width: 30,
    defaultSelected: false,
    getValue: (r) => r.additionalCategoryNames.join(", "),
  },
  {
    id: "teacherSubject",
    label: "Учебен предмет",
    group: "competition",
    width: 22,
    defaultSelected: false,
    getValue: (r) =>
      typeof r.participant?.customData?.teacherSubject === "string"
        ? r.participant.customData.teacherSubject
        : "",
  },

  // 5. Мерки & Меню
  {
    id: "diet",
    label: "Меню / Хранене",
    group: "preferences",
    width: 18,
    defaultSelected: false,
    getValue: (r) =>
      r.registration.diet
        ? (DIET_LABELS[r.registration.diet] ?? r.registration.diet)
        : "",
  },
  {
    id: "tshirtSize",
    label: "Размер тениска",
    group: "preferences",
    width: 16,
    defaultSelected: false,
    getValue: (r) => (r.registration.tshirtSize ?? "").toUpperCase(),
  },
  {
    id: "tshirtGender",
    label: "Кройка тениска",
    group: "preferences",
    width: 16,
    defaultSelected: false,
    getValue: (r) =>
      r.registration.tshirtGender === "male"
        ? "Мъжка"
        : r.registration.tshirtGender === "female"
          ? "Женска"
          : "",
  },
  {
    id: "accommodationType",
    label: "Тип настаняване",
    group: "preferences",
    width: 18,
    defaultSelected: false,
    getValue: (r) =>
      r.registration.accommodationType
        ? (ACCOMMODATION_LABELS[r.registration.accommodationType] ??
          r.registration.accommodationType)
        : "",
  },
  {
    id: "transportationType",
    label: "Тип транспорт",
    group: "preferences",
    width: 22,
    defaultSelected: false,
    getValue: (r) =>
      r.registration.transportationType
        ? (TRANSPORT_LABELS[r.registration.transportationType] ??
          r.registration.transportationType)
        : "",
  },

  // 6. Настойник / Родител
  {
    id: "guardianType",
    label: "Тип настойник",
    group: "guardian",
    width: 18,
    defaultSelected: false,
    getValue: (r) =>
      r.registration.guardianType
        ? (GUARDIAN_TYPE_LABELS[r.registration.guardianType] ??
          r.registration.guardianType)
        : "",
  },
  {
    id: "parentName",
    label: "Име на родител",
    group: "guardian",
    width: 24,
    defaultSelected: false,
    getValue: (r) => r.registration.parentName ?? "",
  },
  {
    id: "parentPhone",
    label: "Телефон на родител",
    group: "guardian",
    width: 20,
    defaultSelected: false,
    getValue: (r) => r.registration.parentPhoneNumber ?? "",
  },
  {
    id: "guardianName",
    label: "Име на придружител",
    group: "guardian",
    width: 24,
    defaultSelected: false,
    getValue: (r) => r.registration.guardianName ?? "",
  },
  {
    id: "guardianPhone",
    label: "Телефон на придружител",
    group: "guardian",
    width: 20,
    defaultSelected: false,
    getValue: (r) => r.registration.guardianPhoneNumber ?? "",
  },

  // 7. Данни за фактура
  {
    id: "accommodationCompanyEik",
    label: "Фактура за настаняване — ЕИК",
    group: "billing",
    width: 26,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "accommodation", "eik"),
  },
  {
    id: "transportCompanyEik",
    label: "Фактура за транспорт — ЕИК",
    group: "billing",
    width: 24,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "transport", "eik"),
  },
  {
    id: "accommodationCompanyName",
    label: "Фактура за настаняване — име",
    group: "billing",
    width: 32,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "accommodation", "name"),
  },
  {
    id: "transportCompanyName",
    label: "Фактура за транспорт — име",
    group: "billing",
    width: 30,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "transport", "name"),
  },
  {
    id: "accommodationCompanyAddress",
    label: "Фактура за настаняване — адрес",
    group: "billing",
    width: 34,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "accommodation", "address"),
  },
  {
    id: "transportCompanyAddress",
    label: "Фактура за транспорт — адрес",
    group: "billing",
    width: 32,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "transport", "address"),
  },
  {
    id: "accommodationCompanyVat",
    label: "Фактура за настаняване — ДДС номер",
    group: "billing",
    width: 30,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "accommodation", "vat"),
  },
  {
    id: "transportCompanyVat",
    label: "Фактура за транспорт — ДДС номер",
    group: "billing",
    width: 28,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "transport", "vat"),
  },
  {
    id: "accommodationCompanyMol",
    label: "Фактура за настаняване — МОЛ",
    group: "billing",
    width: 28,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "accommodation", "mol"),
  },
  {
    id: "transportCompanyMol",
    label: "Фактура за транспорт — МОЛ",
    group: "billing",
    width: 26,
    defaultSelected: false,
    getValue: (r) =>
      getCompanyInvoiceValue(r.registration, "transport", "mol"),
  },

  // 8. Настаняване
  {
    id: "hotel",
    label: "Хотел",
    group: "accommodation",
    width: 20,
    defaultSelected: false,
    getValue: (r) => r.operational?.hotel?.name ?? "",
  },
  {
    id: "room",
    label: "Стая",
    group: "accommodation",
    width: 10,
    defaultSelected: false,
    getValue: (r) => r.operational?.room?.label ?? "",
  },
  {
    id: "travelGroup",
    label: "Група",
    group: "accommodation",
    width: 26,
    defaultSelected: false,
    getValue: (r) => r.operational?.travelGroup?.name ?? "",
  },
  {
    id: "accommodationPayment",
    label: "Плащане — настаняване",
    group: "accommodation",
    width: 20,
    defaultSelected: false,
    getValue: (r) => paymentLabel(r.operational?.payment.accommodationStatus),
  },

  // 9. Логистика
  {
    id: "bus",
    label: "Автобус",
    group: "logistics",
    width: 18,
    defaultSelected: false,
    getValue: (r) => r.operational?.bus?.name ?? "",
  },
  {
    id: "transportAnswers",
    label: "Отговори за транспорта",
    group: "logistics",
    width: 36,
    defaultSelected: false,
    getValue: (r) => r.transportAnswers,
  },
  {
    id: "transportAdvancePayment",
    label: "Транспорт — платен предварително",
    group: "logistics",
    width: 22,
    defaultSelected: false,
    getValue: (r) => paymentLabel(r.operational?.payment.transportAdvanceStatus),
  },
  {
    id: "transportOnBusPayment",
    label: "Транспорт — платен в автобуса",
    group: "logistics",
    width: 22,
    defaultSelected: false,
    getValue: (r) => paymentLabel(r.operational?.payment.transportOnBusStatus),
  },
  {
    id: "boarded",
    label: "Качил се",
    group: "logistics",
    width: 12,
    defaultSelected: false,
    getValue: (r) => yesNo(r.operational?.logistics.boardedAt),
  },
  {
    id: "arrived",
    label: "Пристигнал",
    group: "logistics",
    width: 12,
    defaultSelected: false,
    getValue: (r) => yesNo(r.operational?.logistics.arrivedAt),
  },

  // 10. Статус
  {
    id: "status",
    label: "Статус",
    group: "status",
    width: 16,
    defaultSelected: true,
    getValue: (r) =>
      STATUS_LABELS[r.registration.status] ?? r.registration.status,
  },
  {
    id: "attended",
    label: "Присъствие",
    group: "status",
    width: 16,
    defaultSelected: true,
    getValue: (r) => yesNo(r.operational?.logistics.arrivedAt),
  },
  {
    id: "createdAt",
    label: "Дата на записване",
    group: "status",
    width: 20,
    defaultSelected: false,
    getValue: (r) => formatDate(r.registration.createdAt),
  },
];

export interface ParticipantExportPreset {
  id: string;
  name: string;
  description: string;
  columns: string[];
}

export const PARTICIPANT_EXPORT_PRESETS: ParticipantExportPreset[] = [
  {
    id: "badges",
    name: "Баджове",
    description:
      "Код, трите имена, роля, училище, населено място, категория и клас",
    columns: [
      "code",
      "name",
      "participationRole",
      "schoolFullName",
      "settlement",
      "categoryName",
      "grade",
    ],
  },
  {
    id: "certificates",
    name: "Грамоти & Сертификати",
    description:
      "Трите имена, училище, населено място, категория, подкатегория, клас и роля",
    columns: [
      "name",
      "schoolFullName",
      "settlement",
      "categoryName",
      "subcategoryName",
      "grade",
      "participationRole",
    ],
  },
  {
    id: "catering",
    name: "Тениски & Меню",
    description:
      "Код, трите имена, роля, хранителен режим, размер и кройка на тениска, телефон",
    columns: [
      "code",
      "name",
      "participationRole",
      "diet",
      "tshirtSize",
      "tshirtGender",
      "phone",
    ],
  },
  {
    id: "transport",
    name: "Транспорт",
    description:
      "Код, трите имена, училище, населено място, телефон, тип транспорт, автобус, хотел, отговорите и двете плащания за транспорт, качил се",
    columns: [
      "code",
      "name",
      "schoolFullName",
      "settlement",
      "phone",
      "transportationType",
      "bus",
      "hotel",
      "transportAnswers",
      "transportAdvancePayment",
      "transportOnBusPayment",
      "boarded",
    ],
  },
  {
    id: "all",
    name: "Всички данни",
    description: "Всички налични данни от профила и формата за регистрация",
    columns: participantExportColumns.map((c) => c.id),
  },
];

export const participantExportDefinition: ExportDefinition<ParticipantExportRow> =
  {
    domain: "participants",
    sheetName: "Участници",
    columns: participantExportColumns,
  };
