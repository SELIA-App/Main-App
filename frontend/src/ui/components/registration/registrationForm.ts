import type {
  RegistrationDto,
  RegistrationForm,
  SchoolCityDto,
  SubcategoryDto,
} from "@/core/entities";

export const SCHOOL_ROLES = ["student", "teacher", "director"];
export const STEP_LABELS = ["Вход", "Профил", "Детайли", "Плащане"];

/** Payers that produce an invoice — selecting one implies the invoice fields. */
export const INVOICE_PAYERS = ["school", "organization"];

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
): RegistrationForm {
  const isSchoolRole = SCHOOL_ROLES.includes(v.participationRole);
  const isStudent = v.participationRole === "student";
  const isHotel = v.accommodationType === "organized";
  const wantsInvoice = INVOICE_PAYERS.includes(v.benefactorType);
  const region = cities.find((c) => c.settlement === v.city)?.region ?? null;
  const grade = v.grade ? Number(v.grade) : null;
  // Grade determines the competition bracket; we still persist the derived
  // subcategory so grouping and scoring keep working off it.
  const subcategoryId =
    isStudent && grade != null
      ? (resolveSubcategory(grade, subcategories)?.id ?? null)
      : null;
  const s = <T,>(x: string) => (x ? (x as T) : null);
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
    diet: isHotel ? s<RegistrationForm["diet"]>(v.diet) : null,
    benefactorType: s<RegistrationForm["benefactorType"]>(v.benefactorType),
    benefactorEik: wantsInvoice ? v.benefactorEik || null : null,
    benefactorCompanyName: wantsInvoice ? v.benefactorCompanyName || null : null,
  };
}
