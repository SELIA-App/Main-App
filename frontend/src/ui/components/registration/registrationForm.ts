import type {
  RegistrationDto,
  RegistrationForm,
  SchoolCityDto,
  SubcategoryDto,
  TransportOptionGroupDto,
} from "@/core/entities";

export const SCHOOL_ROLES = ["student", "teacher", "director"];

/** Steps every registration walks; "Плащане" is appended only when it applies. */
const BASE_STEP_LABELS = ["Вход", "Профил", "Детайли"];
export const PAYMENT_STEP_LABEL = "Плащане";
export const STEP_LABELS = [...BASE_STEP_LABELS, PAYMENT_STEP_LABEL];

/** School grades a participant can compete in — the "Клас" dropdown's options. */
export const GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

/** Payers that produce an invoice — selecting one implies the invoice fields. */
export const INVOICE_PAYERS = ["school", "organization"];

/**
 * Only participants the organiser accommodates owe it anything, so the payment
 * step exists only for them — own-accommodation registrations end at "Детайли".
 */
export function needsPayment(accommodationType: string): boolean {
  return accommodationType === "organized";
}

/** The wizard's steps for the current answers (see `needsPayment`). */
export function buildSteps(accommodationType: string): string[] {
  return needsPayment(accommodationType)
    ? [...BASE_STEP_LABELS, PAYMENT_STEP_LABEL]
    : [...BASE_STEP_LABELS];
}

/**
 * Whether the payer's invoice details still have to be typed in. A student paid
 * by their school supplies nothing further — the invoice is raised against the
 * school already on the registration.
 */
export function needsInvoiceFields(
  benefactorType: string,
  participationRole: string,
): boolean {
  if (!INVOICE_PAYERS.includes(benefactorType)) return false;
  return !(benefactorType === "school" && participationRole === "student");
}

// --- Draft persistence (survives reload + the login redirect round-trip) ---

const draftKey = (eventId: string) => `selia:reg-draft:${eventId}`;

export function loadDraft(eventId: string): Values | null {
  try {
    const raw = localStorage.getItem(draftKey(eventId));
    return raw ? (JSON.parse(raw) as Values) : null;
  } catch {
    return null;
  }
}

export function saveDraft(eventId: string, values: Values): void {
  try {
    localStorage.setItem(draftKey(eventId), JSON.stringify(values));
  } catch {
    // Ignore quota / unavailable storage — drafting is best-effort.
  }
}

export function clearDraft(eventId: string): void {
  try {
    localStorage.removeItem(draftKey(eventId));
  } catch {
    // Ignore.
  }
}

export interface Values {
  participationRole: string;
  city: string;
  schoolId: string;
  categoryId: string;
  grade: string;
  tshirtSize: string;
  accommodationType: string;
  transportationType: string;
  transportationDetails: string;
  /** Answers keyed by transport option group id (organised routes only). */
  transportationOptions: Record<string, string>;
  diet: string;
  benefactorType: string;
  benefactorEik: string;
  benefactorCompanyName: string;
}

export function toValues(r: RegistrationDto | null): Values {
  return {
    participationRole: r?.participationRole ?? "",
    city: r?.settlement ?? "",
    schoolId: r?.schoolId ?? "",
    categoryId: r?.categoryId ?? "",
    grade: r?.grade != null ? String(r.grade) : "",
    tshirtSize: r?.tshirtSize ?? "",
    accommodationType: r?.accommodationType ?? "",
    transportationType: r?.transportationType ?? "",
    transportationDetails: r?.transportationDetails ?? "",
    transportationOptions: r?.transportationOptions ?? {},
    diet: r?.diet ?? "",
    benefactorType: r?.benefactorType ?? "",
    benefactorEik: r?.benefactorEik ?? "",
    benefactorCompanyName: r?.benefactorCompanyName ?? "",
  };
}

/** The grade bracket (subcategory) whose [minGrade, maxGrade] contains `grade`. */
export function resolveSubcategory(
  grade: number,
  subcategories: SubcategoryDto[],
): SubcategoryDto | null {
  return (
    subcategories.find(
      (s) =>
        (s.minGrade == null || grade >= s.minGrade) &&
        (s.maxGrade == null || grade <= s.maxGrade),
    ) ?? null
  );
}

export function buildPayload(
  v: Values,
  cities: SchoolCityDto[],
  subcategories: SubcategoryDto[],
  transportOptions: TransportOptionGroupDto[] = [],
): RegistrationForm {
  const isSchoolRole = SCHOOL_ROLES.includes(v.participationRole);
  const isStudent = v.participationRole === "student";
  const isHotel = needsPayment(v.accommodationType);
  // Own-accommodation registrations never reach the payment step, so nothing
  // they may have typed there before switching is carried into the payload.
  const wantsInvoice =
    isHotel && needsInvoiceFields(v.benefactorType, v.participationRole);
  const region = cities.find((c) => c.settlement === v.city)?.region ?? null;
  const grade = v.grade ? Number(v.grade) : null;
  // Grade determines the competition bracket; we still persist the derived
  // subcategory so grouping and scoring keep working off it.
  const subcategoryId =
    isStudent && grade != null
      ? (resolveSubcategory(grade, subcategories)?.id ?? null)
      : null;
  const s = <T,>(x: string) => (x ? (x as T) : null);
  // Only answers to the chosen route's configured questions are sent; anything
  // left over from a previous route (or a deleted question) is dropped.
  const isOrganized = v.transportationType.startsWith("organized_");
  const transportationOptions = isOrganized
    ? Object.fromEntries(
        transportOptions
          .filter((g) => g.transportationType === v.transportationType)
          .map((g) => [g.id, v.transportationOptions[g.id]] as const)
          .filter((entry): entry is readonly [string, string] => !!entry[1]),
      )
    : null;
  return {
    participationRole: v.participationRole as RegistrationForm["participationRole"],
    settlement: v.city || null,
    region,
    schoolId: isSchoolRole ? v.schoolId || null : null,
    categoryId: isStudent ? v.categoryId || null : null,
    subcategoryId,
    grade: isStudent ? grade : null,
    tshirtSize: s<RegistrationForm["tshirtSize"]>(v.tshirtSize),
    accommodationType: s<RegistrationForm["accommodationType"]>(v.accommodationType),
    transportationType: s<RegistrationForm["transportationType"]>(v.transportationType),
    transportationDetails: v.transportationDetails || null,
    transportationOptions,
    diet: isHotel ? s<RegistrationForm["diet"]>(v.diet) : null,
    benefactorType: isHotel
      ? s<RegistrationForm["benefactorType"]>(v.benefactorType)
      : null,
    benefactorEik: wantsInvoice ? v.benefactorEik || null : null,
    benefactorCompanyName: wantsInvoice ? v.benefactorCompanyName || null : null,
  };
}
