import type { OperationalParticipantDto } from "@/core/entities/accommodation";

export interface OpsFilters {
  search?: string;
  /** `eventHotelId`, or the sentinel `"none"` for Без настаняване. */
  hotel?: string;
  busId?: string;
  /** `"boarded" | "not_boarded"` */
  boarding?: string;
  /** A `PaymentStatus`, or `"unset"`. */
  transportPayment?: string;
  schoolId?: string;
  city?: string;
  participationRole?: string;
}

/** Sentinel used by the hotel filter for "Без настаняване" (`hotel === null`). */
export const NO_HOTEL = "none";

/**
 * How many select-style filters currently hold a value.
 *
 * `search` is excluded on purpose: it has its own always-visible field, while
 * this count labels the phone `Филтри` disclosure — which only ever hides the
 * selects. Counting search there would badge the toggle for a filter the user
 * can already see.
 */
export function countActiveFilters(filters: OpsFilters): number {
  return Object.entries(filters).filter(
    ([key, value]) => key !== "search" && value !== undefined && value !== "",
  ).length;
}

function haystack(row: OperationalParticipantDto): string {
  return [
    row.registration.code,
    // `grade` is a number (or null) on the wire, not a string — coerce so the
    // array stays string-typed and empty/null grades drop out via `Boolean`.
    row.registration.grade === null ? null : String(row.registration.grade),
    row.participant?.name,
    // The DTO carries Logto's split OIDC name parts, not combined
    // "firstName"/"lastName" — search both so a query on either half matches.
    row.participant?.givenName,
    row.participant?.familyName,
    row.participant?.phone,
    row.participant?.email,
    row.guardian?.name,
    row.guardian?.phone,
    row.school?.name,
    row.school?.settlement,
    row.hotel?.name,
    row.room?.label,
    row.bus?.name,
    row.travelGroup?.name,
    // Staff-only note (e.g. "настанени заедно с …") — searchable so a desk
    // can find everyone a rooming request mentions.
    row.logistics.note,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function matchesSearch(
  row: OperationalParticipantDto,
  term: string,
): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  // Built once per row, then tested against every token — O(rows), not
  // O(rows × tokens).
  const h = haystack(row);
  // Every whitespace-separated token must appear, so "иван софия" narrows.
  return t.split(/\s+/).every((token) => h.includes(token));
}

export function applyFilters(
  rows: OperationalParticipantDto[],
  filters: OpsFilters,
): OperationalParticipantDto[] {
  return rows.filter((row) => {
    if (filters.search && !matchesSearch(row, filters.search)) return false;

    if (filters.hotel) {
      if (filters.hotel === NO_HOTEL) {
        if (row.hotel !== null) return false;
      } else if (row.hotel?.eventHotelId !== filters.hotel) {
        return false;
      }
    }

    if (filters.busId && row.bus?.id !== filters.busId) return false;

    if (filters.boarding === "boarded" && row.logistics.boardedAt === null)
      return false;
    if (filters.boarding === "not_boarded" && row.logistics.boardedAt !== null)
      return false;

    if (filters.transportPayment) {
      const v = row.payment.transportOnBusStatus;
      if (filters.transportPayment === "unset" ? v !== null : v !== filters.transportPayment)
        return false;
    }

    if (filters.schoolId && row.school?.id !== filters.schoolId) return false;
    if (filters.city && row.school?.settlement !== filters.city) return false;
    if (
      filters.participationRole &&
      row.registration.participationRole !== filters.participationRole
    )
      return false;

    return true;
  });
}
