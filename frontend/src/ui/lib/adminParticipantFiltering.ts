import type { AdminParticipant } from "@/ui/pages/events/views/AdminParticipantsView";
import { normalizeSearchText } from "./searchText.ts";

export interface AdminParticipantFilters {
  search: string;
  categoryId: string;
  subcategoryId: string;
  /** Takes part in this additional category. */
  additionalCategoryId: string;
  busId: string;
  schoolId: string;
  city: string;
  role: string;
  boarding: string;
  arrival: string;
  submitted: string;
}

export const emptyAdminParticipantFilters: AdminParticipantFilters = {
  search: "",
  categoryId: "",
  subcategoryId: "",
  additionalCategoryId: "",
  busId: "",
  schoolId: "",
  city: "",
  role: "",
  boarding: "",
  arrival: "",
  submitted: "",
};

export type AdminParticipantFilterKey = Exclude<keyof AdminParticipantFilters, "search">;

export function filterAdminParticipants(
  rows: AdminParticipant[],
  filters: AdminParticipantFilters,
): AdminParticipant[] {
  const words = normalizeSearchText(filters.search).split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    const registration = row.registration;
    const ops = row.operational;
    if (words.length) {
      const haystack = normalizeSearchText([
        row.code, row.name, row.email, row.phone, row.category,
        ...(registration?.additionalCategories ?? []).map((c) => c.name), row.schoolName, row.schoolShortName,
        ops?.school?.name, ops?.school?.settlement, ops?.bus?.name,
        registration?.settlement,
      ].filter(Boolean).join(" "));
      if (!words.every((word) => haystack.includes(word))) return false;
    }
    if (filters.categoryId && registration?.categoryId !== filters.categoryId) return false;
    if (filters.subcategoryId && registration?.subcategoryId !== filters.subcategoryId) return false;
    if (
      filters.additionalCategoryId &&
      !registration?.additionalCategories?.some((c) => c.id === filters.additionalCategoryId)
    ) return false;
    if (filters.busId && (filters.busId === "none" ? ops?.bus != null : ops?.bus?.id !== filters.busId)) return false;
    if (filters.schoolId && (filters.schoolId === "none" ? registration?.schoolId != null : registration?.schoolId !== filters.schoolId)) return false;
    if (filters.city && (ops?.school?.settlement ?? registration?.settlement) !== filters.city) return false;
    if (filters.role && registration?.participationRole !== filters.role) return false;
    if (filters.boarding) {
      if (!ops || (registration?.transportationType !== "organized_sofia" &&
        registration?.transportationType !== "organized_plovdiv") ||
        (filters.boarding === "yes") !== Boolean(ops.logistics.boardedAt)) return false;
    }
    if (filters.arrival && (!ops || (filters.arrival === "yes") !== Boolean(ops.logistics.arrivedAt))) return false;
    if (filters.submitted) {
      if (filters.submitted === "no" && !ops) return false;
      if ((filters.submitted === "yes") !== Boolean(row.turnedInAt)) return false;
    }
    return true;
  });
}
