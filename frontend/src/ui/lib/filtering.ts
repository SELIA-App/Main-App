import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { isAwaitingPlacement } from "@/ui/components/accommodation/labels";
import { parseReplacementFromNote } from "./participantReplacement";

export interface OpsFilters {
  search?: string;
  /** `eventHotelId`, or one of the sentinels `OWN_ACCOMMODATION` / `AWAITING_PLACEMENT`. */
  hotel?: string;
  busId?: string;
  /** `"boarded" | "not_boarded" | "not_coming"`; „Няма да дойде“ is neither of the first two. */
  boarding?: string;
  /** A `PaymentStatus`, or `"unset"`. */
  transportPayment?: string;
  /** An `ArrivalStatus` */
  arrivalStatus?: string;
  schoolId?: string;
  city?: string;
  participationRole?: string;
  onlySubstituted?: boolean;
}

/** Hotel-filter sentinel for own accommodation („Собствено“). */
export const OWN_ACCOMMODATION = "own";
/** Hotel-filter sentinel for organised accommodation with no hotel yet („Очаква разпределение“). */
export const AWAITING_PLACEMENT = "awaiting";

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
    ([key, value]) =>
      key !== "search" &&
      value !== undefined &&
      value !== "" &&
      value !== false,
  ).length;
}

const haystackCache = new WeakMap<OperationalParticipantDto, string>();

export function getHaystack(row: OperationalParticipantDto): string {
  let cached = haystackCache.get(row);
  if (cached === undefined) {
    cached = [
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
      row.registration.guardianType !== "standalone" ? row.registration.guardianName : null,
      row.registration.guardianType !== "standalone" ? row.registration.guardianPhoneNumber : null,
      row.registration.guardianType !== "standalone" ? row.registration.parentName : null,
      row.registration.guardianType !== "standalone" ? row.registration.parentPhoneNumber : null,
      row.school?.name,
      row.school?.settlement,
      row.hotel?.name,
      row.room?.label,
      row.bus?.name,
      row.travelGroup?.name,
      // Staff-only note (e.g. "настанени заедно с …") — searchable so a desk
      // can find everyone a rooming request mentions.
      row.logistics.note,
      row.registration.cancellationReason,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    haystackCache.set(row, cached);
  }
  return cached;
}

export function matchesSearch(
  row: OperationalParticipantDto,
  term: string,
): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  const h = getHaystack(row);
  const tokens = t.split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    if (!h.includes(tokens[i])) return false;
  }
  return true;
}

export function applyFilters(
  rows: OperationalParticipantDto[],
  filters: OpsFilters,
  options?: {
    substitutionByReplacementId?:
      | ReadonlyMap<string, unknown>
      | ReadonlySet<string>;
  },
): OperationalParticipantDto[] {
  const rawSearch = filters.search?.trim().toLowerCase();
  const tokens =
    rawSearch && rawSearch.length > 0
      ? rawSearch.split(/\s+/).filter(Boolean)
      : null;
  const hasTokens = tokens !== null && tokens.length > 0;

  return rows.filter((row) => {
    if (filters.onlySubstituted) {
      const isSub = Boolean(
        options?.substitutionByReplacementId?.has(row.registration.id) ||
          parseReplacementFromNote(row.logistics.note),
      );
      if (!isSub) return false;
    }

    if (hasTokens) {
      const h = getHaystack(row);
      for (let i = 0; i < tokens.length; i++) {
        if (!h.includes(tokens[i])) return false;
      }
    }

    if (filters.hotel) {
      const type = row.registration.accommodationType;
      if (filters.hotel === OWN_ACCOMMODATION) {
        if (type !== "personal") return false;
      } else if (filters.hotel === AWAITING_PLACEMENT) {
        if (!isAwaitingPlacement(type, row.hotel)) return false;
      } else if (type === "personal" || row.hotel?.eventHotelId !== filters.hotel) {
        return false;
      }
    }

    if (filters.busId && row.bus?.id !== filters.busId) return false;

    if (filters.boarding === "boarded" && row.logistics.boardedAt === null)
      return false;
    if (
      filters.boarding === "not_boarded" &&
      (row.logistics.boardedAt !== null || !row.logistics.willAttend)
    )
      return false;
    if (filters.boarding === "not_coming" && row.logistics.willAttend) return false;

    if (filters.transportPayment) {
      const v = row.payment.transportOnBusStatus;
      if (filters.transportPayment === "unset" ? v !== null : v !== filters.transportPayment)
        return false;
    }

    if (filters.arrivalStatus && row.logistics.status !== filters.arrivalStatus) {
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
