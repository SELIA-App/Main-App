import type { FieldGroup, ParticipantRowDto } from "@/core/entities/participant-list";
import {
  ACCOMMODATION_LABELS,
  GUARDIAN_TYPE_LABELS,
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUS_LABELS,
  TRANSPORTATION_LABELS,
  TRANSPORT_ROUTE_LABELS,
} from "../../core/entities/registration.ts";
import {
  ACCOMMODATION_KIND_LABELS,
  ARRIVAL_STATUS_LABELS,
  AWAITING_PLACEMENT_LABEL,
  CALL_STATUS_LABELS,
  DIET_LABELS,
  GENDER_LABELS,
  PAYMENT_STATUS_LABELS,
  TSHIRT_LABELS,
  payerSummary,
  placementLabel,
} from "../components/accommodation/labels.ts";
import { formatSofiaDate, formatSofiaDateTime } from "../../lib/datetime.ts";
import { CERTIFICATE_STATUS_LABELS } from "../../core/entities/participation.ts";

/**
 * The participant fields the expanded participant table can show, filter,
 * group and export. Each reads one row of the participant list (ADR 0002) and
 * is available only when the viewer's list carries one of its field groups.
 */

export type ColumnType = "text" | "choice" | "number" | "date" | "dateTime" | "boolean";
export type ColumnValue = string | number | boolean | null;

export type FilterOperator =
  | "contains"
  | "equals"
  | "anyOf"
  | "between"
  | "empty"
  | "notEmpty"
  | "isTrue"
  | "isFalse";

/** The filter operators each column type supports. */
export const COLUMN_OPERATORS: Record<ColumnType, readonly FilterOperator[]> = {
  text: ["contains", "equals", "empty", "notEmpty"],
  choice: ["anyOf", "empty", "notEmpty"],
  number: ["equals", "between", "empty", "notEmpty"],
  date: ["between", "empty", "notEmpty"],
  dateTime: ["between", "empty", "notEmpty"],
  boolean: ["isTrue", "isFalse", "empty"],
};

/** Names the row carries only as ids. */
export interface ParticipantColumnContext {
  categoryName: (id: string) => string | null;
  subcategoryName: (id: string) => string | null;
  /** The ids of a transport route's questions, in the order the form asks them. */
  transportQuestionIds: (transportationType: string) => readonly string[];
}

export interface ParticipantColumn {
  /** Stable: saved URLs refer to columns by id. */
  id: string;
  label: string;
  /** Available when the viewer's list carries any of these field groups. */
  groups: readonly FieldGroup[];
  type: ColumnType;
  /** Default width in px. */
  size: number;
  value: (row: ParticipantRowDto, context: ParticipantColumnContext) => ColumnValue;
  /**
   * The cell's lines when it says more than the value (e.g. the route under
   * `Организиран`). Search and export read them too; filters, sorting and
   * grouping keep to the value. Not consulted for an empty value.
   */
  lines?: (row: ParticipantRowDto, context: ParticipantColumnContext) => string[] | null;
  /** A label the table shows left of the lines, centred beside them (e.g. the kind of guardian). */
  aside?: (row: ParticipantRowDto, context: ParticipantColumnContext) => string | null;
  /**
   * What rows are grouped by when one value can name different things (two
   * schools of the same name): a key, and the heading that tells them apart.
   */
  groupBy?: (row: ParticipantRowDto, context: ParticipantColumnContext) => { key: string; label: string } | null;
  /** Orders values ahead of their type (lower first), e.g. own transport last. */
  rank?: (value: ColumnValue) => number;
  /** Display labels of a choice column's values. */
  options?: Record<string, string>;
  /** Rows can be grouped under its values. */
  groupable: boolean;
  /**
   * Expected to differ from one participant to the next (a name, a code, a
   * time), so „Оцвети различните“ compares it only when asked to.
   */
  individual?: boolean;
  /**
   * Group and table summaries total it. Only yes/no facts qualify (their
   * total is a count); grades, ranks and codes are labels, never summed.
   */
  summable: boolean;
}

type Spec = Omit<ParticipantColumn, "type" | "size" | "groupable" | "summable"> &
  Partial<Pick<ParticipantColumn, "size" | "groupable">>;

const text = (spec: Spec): ParticipantColumn =>
  ({ size: 170, groupable: false, ...spec, type: "text", summable: false });
const choice = (spec: Spec & { options: Record<string, string> }): ParticipantColumn =>
  ({ size: 160, groupable: true, ...spec, type: "choice", summable: false });
const number = (spec: Spec): ParticipantColumn =>
  ({ size: 90, groupable: true, ...spec, type: "number", summable: false });
const date = (spec: Spec): ParticipantColumn =>
  ({ size: 120, groupable: false, ...spec, type: "date", summable: false });
const dateTime = (spec: Spec): ParticipantColumn =>
  ({ size: 170, groupable: false, individual: true, ...spec, type: "dateTime", summable: false });
const yesNo = (spec: Spec): ParticipantColumn =>
  ({ size: 120, groupable: true, ...spec, type: "boolean", summable: true });

const BASICS = ["basics"] as const;
const TRAVEL = ["travel"] as const;
const ACCOMMODATION = ["accommodation"] as const;
const PERSONAL = ["personal"] as const;
const CERTIFICATES = ["certificates"] as const;
const TURN_IN = ["turnIn"] as const;
const ADMIN = ["admin"] as const;

const nonEmpty = (value: string | null | undefined) => value?.trim() || null;

/** The accompanying adult from the form; a parent who accompanies is the parent named on it. */
function guardianOrParent(
  row: ParticipantRowDto,
  guardian: "guardianName" | "guardianPhoneNumber",
  parent: "parentName" | "parentPhoneNumber",
): string | null {
  const personal = row.personal;
  if (!personal) return null;
  return nonEmpty(personal[guardian]) ?? (personal.guardianType === "parent" ? nonEmpty(personal[parent]) : null);
}

/** The accompanying adult's name and phone, beside the kind of guardian. */
function companionLines(row: ParticipantRowDto): string[] | null {
  const name = guardianOrParent(row, "guardianName", "parentName");
  const phone = guardianOrParent(row, "guardianPhoneNumber", "parentPhoneNumber");
  return name || phone ? [name ?? "—", ...(phone ? [phone] : [])] : null;
}

/** Own transport or accommodation after the organised kinds. */
const ownLast = (own: string) => (value: ColumnValue) => (value === own ? 1 : 0);

/**
 * The answers to a route's transport questions in the form's order; answers
 * to questions since removed follow.
 */
function transportAnswers(row: ParticipantRowDto, context: ParticipantColumnContext): string[] {
  const type = row.travel?.transportationType;
  const picked = row.travel?.transportationOptions ?? {};
  if (!type) return [];
  const ids = context.transportQuestionIds(type);
  const rest = Object.keys(picked).filter((id) => !ids.includes(id));
  return [...ids, ...rest].flatMap((id) => nonEmpty(picked[id]) ?? []);
}

const isOrganized = (row: ParticipantRowDto) =>
  row.travel?.transportationType === "organized_sofia" || row.travel?.transportationType === "organized_plovdiv";

/** Organised transport with no bus yet. */
const awaitingBus = (row: ParticipantRowDto) => (isOrganized(row) ? !row.travel?.bus : null);

/** Organised accommodation whose travel group has no hotel yet. */
const awaitingHotel = (row: ParticipantRowDto) =>
  row.accommodation?.accommodationType === "organized" && row.travel ? !row.travel.hotel : null;

/**
 * `Организиран`, then `от София` with the only answer, or each answer on its
 * own line, then the bus or that it awaits one.
 */
function transportLines(row: ParticipantRowDto, context: ParticipantColumnContext): string[] | null {
  const type = row.travel?.transportationType;
  if (type !== "organized_sofia" && type !== "organized_plovdiv") return null;
  const answers = transportAnswers(row, context);
  const route = `от ${TRANSPORT_ROUTE_LABELS[type]}`;
  const bus = row.travel?.bus?.name ?? AWAITING_PLACEMENT_LABEL;
  return answers.length === 1
    ? ["Организиран", `${route}, ${answers[0]}`, bus]
    : ["Организиран", route, ...answers, bus];
}

/** `Организирано`, then the hotel and room, or that the group awaits a hotel. */
function accommodationLines(row: ParticipantRowDto): string[] | null {
  if (row.accommodation?.accommodationType !== "organized" || !row.travel) return null;
  const hotel = row.travel.hotel?.name;
  const room = row.accommodation.room?.label;
  return [
    ACCOMMODATION_KIND_LABELS.organized,
    hotel ? (room ? `${hotel}, стая ${room}` : hotel) : AWAITING_PLACEMENT_LABEL,
  ];
}

/** In the participant list's order: active registrations before cancelled ones. */
const STATUS_OPTIONS = {
  confirmed: REGISTRATION_STATUS_LABELS.confirmed,
  waitlisted: REGISTRATION_STATUS_LABELS.waitlisted,
  cancelled_by_participant: REGISTRATION_STATUS_LABELS.cancelled_by_participant,
  cancelled_by_admin: REGISTRATION_STATUS_LABELS.cancelled_by_admin,
};

/**
 * The columns staff reach for most, marked with a star wherever a column is
 * picked. Fixed here, the same for everyone.
 */
export const IMPORTANT_COLUMN_IDS: ReadonlySet<string> = new Set([
  "code", "name", "shortName", "roleGrade", "category", "school", "participantSettlement", "allCategories", "grade", "phone", "companion",
  "willAttend", "arrived",
]);

/** A column's name in the lists that pick it, starred when it is important. */
export const pickerLabel = (column: ParticipantColumn) =>
  (IMPORTANT_COLUMN_IDS.has(column.id) ? `★ ${column.label}` : column.label);

/**
 * A phone written with its country code but without the „+“ (`359888…`) gets
 * the „+“. Local numbers (`0888…`), ones that already have it, and short or
 * non-numeric values are shown as entered.
 */
export function internationalPhone(phone: string | null): string | null {
  if (!phone) return phone;
  const trimmed = phone.trim();
  return /^[1-9][\d\s]*$/.test(trimmed) && trimmed.replace(/\s/g, "").length >= 10 ? `+${trimmed}` : phone;
}

/** Columns whose cells open the participant's details. */
export const DETAILS_COLUMN_IDS: ReadonlySet<string> = new Set(["code", "name", "shortName"]);

/**
 * The shown columns (in order) whose cells open a participant's details: those in
 * {@link DETAILS_COLUMN_IDS}, or the first column when none of them is shown.
 */
export function detailsColumnIds(shown: readonly string[]): ReadonlySet<string> {
  const usual = shown.filter((id) => DETAILS_COLUMN_IDS.has(id));
  return new Set(usual.length ? usual : shown.slice(0, 1));
}

export const PARTICIPANT_COLUMNS: readonly ParticipantColumn[] = [
  text({ id: "code", individual: true, label: "Код", groups: BASICS, size: 90, value: (row) => row.basics.code }),
  text({ id: "name", individual: true, label: "Име", groups: BASICS, size: 240, value: (row) => row.basics.name }),
  text({
    id: "shortName", individual: true, label: "Имена със съкратено бащино", groups: BASICS, size: 220,
    value: (row) => row.basics.shortName,
  }),
  text({ id: "givenName", individual: true, label: "Собствено име", groups: BASICS, value: (row) => row.basics.givenName }),
  text({ id: "middleName", individual: true, label: "Бащино име", groups: BASICS, value: (row) => row.basics.middleName }),
  text({ id: "familyName", individual: true, label: "Фамилия", groups: BASICS, value: (row) => row.basics.familyName }),
  choice({ id: "status", label: "Статус", groups: BASICS, options: STATUS_OPTIONS, value: (row) => row.basics.status }),
  choice({ id: "role", label: "Роля", groups: BASICS, size: 130, options: PARTICIPATION_ROLE_LABELS, value: (row) => row.basics.participationRole }),
  choice({
    // Filters and groups by the role; sort by `grade` after it to order the students by grade.
    id: "roleGrade", individual: true, label: "Роля и клас", groups: BASICS, size: 130, options: PARTICIPATION_ROLE_LABELS,
    value: (row) => row.basics.participationRole,
    lines: (row) => (row.basics.participationRole === "student" && row.basics.grade != null
      ? [PARTICIPATION_ROLE_LABELS.student, `${row.basics.grade} клас`]
      : null),
  }),
  text({
    id: "category", label: "Категория", groups: BASICS, groupable: true,
    value: (row, context) => (row.basics.categoryId ? context.categoryName(row.basics.categoryId) : null),
  }),
  text({
    id: "additionalCategories", label: "Допълнителни категории", groups: BASICS, size: 200,
    value: (row) => row.basics.additionalCategories?.map((c) => c.name).join(", ") || null,
  }),
  text({
    // The main category first, then the additional ones in the order they were added.
    id: "allCategories", label: "Категории (всички)", groups: BASICS, size: 220,
    value: (row, context) => [
      row.basics.categoryId ? context.categoryName(row.basics.categoryId) : null,
      ...(row.basics.additionalCategories ?? []).map((category) => category.name),
    ].filter(Boolean).join(", ") || null,
  }),
  text({
    id: "subcategory", label: "Група по клас", groups: BASICS, size: 140, groupable: true,
    value: (row, context) => (row.basics.subcategoryId ? context.subcategoryName(row.basics.subcategoryId) : null),
  }),
  number({ id: "grade", individual: true, label: "Клас", groups: BASICS, size: 70, value: (row) => row.basics.grade }),
  text({
    id: "school", label: "Училище", groups: BASICS, size: 220, groupable: true,
    value: (row) => row.basics.school?.name ?? null,
    lines: ({ basics: { school } }) => (school?.settlement ? [school.name, school.settlement] : null),
    groupBy: ({ basics: { school } }) => school && {
      key: school.id,
      label: school.settlement ? `${school.name}, ${school.settlement}` : school.name,
    },
  }),
  text({
    id: "settlement", label: "Населено място на училището", groups: BASICS, size: 150, groupable: true,
    value: (row) => row.basics.school?.settlement ?? row.basics.settlement,
  }),
  text({
    // The city given on the form, whatever the school's.
    id: "participantSettlement", label: "Населено място на участника", groups: BASICS, size: 150, groupable: true,
    value: (row) => row.basics.settlement,
  }),

  text({
    id: "phone", individual: true, label: "Телефон", groups: TRAVEL, size: 150,
    value: (row) => internationalPhone(row.travel?.phone ?? null),
  }),
  text({ id: "guardian", label: "Придружител (профил)", groups: TRAVEL, value: (row) => row.travel?.guardian?.name ?? null }),
  choice({
    id: "transport", label: "Транспорт", groups: TRAVEL, size: 180, options: TRANSPORTATION_LABELS,
    value: (row) => row.travel?.transportationType ?? null, lines: transportLines, rank: ownLast("personal"),
  }),
  text({
    id: "transportOptions", label: "Подробности за пътуването", groups: TRAVEL, size: 200, groupable: true,
    value: (row, context) => nonEmpty(transportAnswers(row, context).join(", ")),
  }),
  text({ id: "bus", label: "Автобус", groups: TRAVEL, size: 140, groupable: true, value: (row) => row.travel?.bus?.name ?? null }),
  // Organised transport only: who still has no bus.
  yesNo({ id: "awaitingBus", label: "Очаква автобус", groups: TRAVEL, value: awaitingBus }),
  yesNo({ id: "boarded", label: "Качен в автобуса", groups: TRAVEL, value: (row) => Boolean(row.travel?.boardedAt) }),
  dateTime({ id: "boardedAt", label: "Качен в автобуса на", groups: TRAVEL, value: (row) => row.travel?.boardedAt ?? null }),
  choice({
    id: "transportStatus", label: "Плащане транспорт", groups: TRAVEL, size: 190,
    options: PAYMENT_STATUS_LABELS, value: (row) => row.travel?.transportStatus ?? null,
  }),
  text({ id: "hotel", label: "Хотел", groups: TRAVEL, groupable: true, value: (row) => row.travel?.hotel?.name ?? null }),

  choice({
    id: "accommodation", label: "Настаняване", groups: ACCOMMODATION, options: ACCOMMODATION_LABELS,
    value: (row) => row.accommodation?.accommodationType ?? null, lines: accommodationLines,
  }),
  // Organised accommodation only: whose travel group still has no hotel.
  yesNo({ id: "awaitingHotel", label: "Очаква хотел", groups: ACCOMMODATION, value: awaitingHotel }),
  text({
    // The hotel without the travel field group cannot be told, so only the kind of stay.
    id: "placement", label: "Място на настаняване", groups: ACCOMMODATION, size: 180, groupable: true,
    rank: (value) => (value === ACCOMMODATION_KIND_LABELS.personal ? 2 : value === AWAITING_PLACEMENT_LABEL ? 1 : 0),
    value: (row) => {
      const type = row.accommodation?.accommodationType ?? null;
      if (!row.travel) return type ? ACCOMMODATION_KIND_LABELS[type] : null;
      return nonEmpty(placementLabel(type, row.travel.hotel).replace(/^—$/, ""));
    },
  }),
  text({
    id: "travelGroup", label: "Пътуваща група", groups: ACCOMMODATION, groupable: true,
    value: (row) => row.accommodation?.travelGroup?.name ?? null,
  }),
  text({ id: "room", label: "Стая", groups: ACCOMMODATION, size: 100, groupable: true, value: (row) => row.accommodation?.room?.label ?? null }),
  choice({
    id: "accommodationStatus", label: "Плащане на настаняването", groups: ACCOMMODATION, size: 190,
    options: PAYMENT_STATUS_LABELS, value: (row) => row.accommodation?.accommodationStatus ?? null,
  }),
  yesNo({ id: "willAttend", label: "Ще присъства", groups: ACCOMMODATION, value: (row) => row.accommodation?.willAttend ?? null }),
  choice({
    id: "callStatus", label: "Обаждане (настаняване)", groups: ACCOMMODATION, size: 180, options: CALL_STATUS_LABELS,
    value: (row) => row.accommodation?.callStatus ?? null,
  }),
  choice({
    id: "logisticsCallStatus", label: "Обаждане (логистика)", groups: TRAVEL, size: 180, options: CALL_STATUS_LABELS,
    value: (row) => row.travel?.logisticsCallStatus ?? null,
  }),
  choice({
    id: "arrivalStatus", label: "Пристигане", groups: ACCOMMODATION, options: ARRIVAL_STATUS_LABELS,
    value: (row) => row.accommodation?.arrivalStatus ?? null,
  }),
  yesNo({ id: "arrived", label: "Дошъл на място", groups: ACCOMMODATION, value: (row) => Boolean(row.accommodation?.arrivedAt) }),
  dateTime({ id: "arrivedAt", label: "Дошъл на", groups: ACCOMMODATION, value: (row) => row.accommodation?.arrivedAt ?? null }),
  yesNo({ id: "badgeIssued", label: "Получен бадж", groups: ACCOMMODATION, value: (row) => Boolean(row.accommodation?.badgeIssuedAt) }),
  text({ id: "note", individual: true, label: "Служебна бележка", groups: ACCOMMODATION, size: 240, value: (row) => row.accommodation?.note ?? null }),

  text({ id: "email", individual: true, label: "Имейл", groups: PERSONAL, size: 220, value: (row) => row.personal?.email ?? null }),
  text({ id: "username", individual: true, label: "Потребителско име", groups: PERSONAL, value: (row) => row.personal?.username ?? null }),
  date({ id: "birthdate", individual: true, label: "Дата на раждане", groups: PERSONAL, value: (row) => row.personal?.birthdate ?? null }),
  choice({ id: "gender", individual: true, label: "Пол", groups: PERSONAL, size: 90, options: GENDER_LABELS, value: (row) => row.personal?.gender ?? null }),
  text({ id: "region", label: "Област", groups: PERSONAL, groupable: true, value: (row) => row.personal?.region ?? null }),
  text({ id: "teacherSubject", label: "Предмет на преподаване", groups: PERSONAL, groupable: true, value: (row) => row.personal?.teacherSubject ?? null }),
  choice({ id: "diet", label: "Храна", groups: PERSONAL, size: 130, options: DIET_LABELS, value: (row) => row.personal?.diet ?? null }),
  choice({ id: "tshirtSize", label: "Размер на тениска", groups: PERSONAL, size: 110, options: TSHIRT_LABELS, value: (row) => row.personal?.tshirtSize ?? null }),
  choice({ id: "tshirtGender", label: "Модел на тениска", groups: PERSONAL, size: 110, options: GENDER_LABELS, value: (row) => row.personal?.tshirtGender ?? null }),
  choice({ id: "guardianType", label: "Придружаване", groups: PERSONAL, options: GUARDIAN_TYPE_LABELS, value: (row) => row.personal?.guardianType ?? null }),
  choice({
    id: "companion", label: "Придружител", groups: PERSONAL, size: 240, options: GUARDIAN_TYPE_LABELS,
    value: (row) => row.personal?.guardianType ?? null,
    lines: companionLines,
    aside: (row) => (companionLines(row) && row.personal?.guardianType ? GUARDIAN_TYPE_LABELS[row.personal.guardianType] : null),
  }),
  text({ id: "guardianName", label: "Име на придружител", groups: PERSONAL, value: (row) => guardianOrParent(row, "guardianName", "parentName") }),
  text({
    id: "guardianPhoneNumber", label: "Телефон на придружител", groups: PERSONAL, size: 150,
    value: (row) => guardianOrParent(row, "guardianPhoneNumber", "parentPhoneNumber"),
  }),
  text({ id: "guardianPhone", label: "Телефон на придружител (профил)", groups: PERSONAL, size: 150, value: (row) => row.personal?.guardianPhone ?? null }),
  text({ id: "parentName", label: "Име на родител", groups: PERSONAL, value: (row) => row.personal?.parentName ?? null }),
  text({ id: "parentPhoneNumber", label: "Телефон на родител", groups: PERSONAL, size: 150, value: (row) => row.personal?.parentPhoneNumber ?? null }),
  text({
    id: "payer", label: "Кой плаща", groups: PERSONAL, size: 200, groupable: true,
    value: (row) => (row.personal?.payment ? nonEmpty(payerSummary(row.personal.payment).replace(/^—$/, "")) : null),
  }),

  choice({
    id: "certificate", label: "Сертификат", groups: CERTIFICATES, size: 150, options: CERTIFICATE_STATUS_LABELS,
    value: (row) => row.certificates?.certificateStatus ?? null,
  }),
  number({ id: "rank", label: "Място", groups: CERTIFICATES, size: 80, value: (row) => row.certificates?.rank ?? null }),
  yesNo({ id: "laureate", label: "Лауреат", groups: CERTIFICATES, value: (row) => row.certificates?.laureate ?? null }),
  yesNo({
    id: "attended", label: "Присъствал", groups: ["certificates", "turnIn", "admin"],
    value: (row) => row.certificates?.attended ?? row.turnIn?.attended ?? row.admin?.attended ?? null,
  }),

  yesNo({ id: "turnedIn", label: "Предал работа", groups: TURN_IN, value: (row) => (row.turnIn ? Boolean(row.turnIn.turnedInAt) : null) }),
  dateTime({ id: "turnedInAt", label: "Предал работа на", groups: TURN_IN, value: (row) => row.turnIn?.turnedInAt ?? null }),

  dateTime({ id: "createdAt", label: "Дата на регистрация", groups: ADMIN, value: (row) => row.admin?.createdAt ?? null }),
  dateTime({ id: "updatedAt", label: "Последна промяна", groups: ADMIN, value: (row) => row.admin?.updatedAt ?? null }),
  text({ id: "cancellationReason", label: "Причина за отказ", groups: ADMIN, size: 220, value: (row) => row.admin?.cancellationReason ?? null }),
  dateTime({ id: "cancelledAt", label: "Отказана на", groups: ADMIN, value: (row) => row.admin?.cancelledAt ?? null }),
  text({ id: "cancelledByName", label: "Отказана от", groups: ADMIN, value: (row) => row.admin?.cancelledByName ?? null }),
];

/** Field group headings, in the order the column picker lists them. */
export const FIELD_GROUP_LABELS: Record<FieldGroup, string> = {
  basics: "Основни",
  travel: "Пътуване",
  accommodation: "Настаняване и пристигане",
  personal: "Лични данни",
  certificates: "Сертификати",
  turnIn: "Предаване на работа",
  awards: "Награждаване",
  admin: "Регистрация",
};

/** The columns whose data the viewer's participant list carries. */
export function availableColumns(groups: readonly FieldGroup[]): ParticipantColumn[] {
  return PARTICIPANT_COLUMNS.filter((column) => column.groups.some((group) => groups.includes(group)));
}

/** The field group a column is listed under for a viewer holding `groups`. */
export function fieldGroupOf(column: ParticipantColumn, groups: readonly FieldGroup[]): FieldGroup | undefined {
  return column.groups.find((group) => groups.includes(group));
}

const isEmpty = (value: ColumnValue) => value === null || value === "";

/** The value as the table shows it. */
export function formatColumnValue(column: ParticipantColumn, value: ColumnValue): string {
  if (isEmpty(value)) return "—";
  switch (column.type) {
    case "boolean":
      return value ? "Да" : "Не";
    case "choice":
      return column.options?.[String(value)] ?? String(value);
    case "date":
      return formatSofiaDate(String(value));
    case "dateTime":
      return formatSofiaDateTime(String(value));
    default:
      return String(value);
  }
}

/** The value as an export cell: numbers stay numbers, empty values stay empty. */
export function exportColumnValue(column: ParticipantColumn, value: ColumnValue): string | number {
  if (isEmpty(value)) return "";
  if (column.type === "number") return Number(value);
  return formatColumnValue(column, value);
}

/** A row's cell as the table shows it, one entry per line. */
export function cellLines(column: ParticipantColumn, row: ParticipantRowDto, context: ParticipantColumnContext): string[] {
  const value = column.value(row, context);
  return (!isEmpty(value) && column.lines?.(row, context)) || [formatColumnValue(column, value)];
}

/** A row's cell in an export: its lines joined by line breaks. */
export function exportCell(column: ParticipantColumn, row: ParticipantRowDto, context: ParticipantColumnContext): string | number {
  const value = column.value(row, context);
  const lines = !isEmpty(value) && column.lines?.(row, context);
  return lines ? [cellAside(column, row, context), ...lines].filter(Boolean).join("\n") : exportColumnValue(column, value);
}

/** The label a row's cell shows beside its lines, if any. */
export function cellAside(column: ParticipantColumn, row: ParticipantRowDto, context: ParticipantColumnContext): string | null {
  return isEmpty(column.value(row, context)) ? null : (column.aside?.(row, context) ?? null);
}
