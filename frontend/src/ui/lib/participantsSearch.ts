import type { AdminParticipantFilters } from "./adminParticipantFiltering.ts";
import { expandedTableParam } from "./expandedParticipantTable.ts";

/**
 * The event participant page's URL: the simple table's drilldown, filters and
 * drawer selection, and, independently of them, the expanded table.
 */
export type ParticipantsSearch = Partial<AdminParticipantFilters> & {
  filter?: string;
  participant?: string;
  /** Present while the expanded table is open: its configuration, as written in the URL. */
  expanded?: unknown;
};

const text = (value: unknown) => (typeof value === "string" ? value : undefined);

export function validateParticipantsSearch(search: Record<string, unknown>): ParticipantsSearch {
  return {
    filter: text(search.filter),
    participant: text(search.participant),
    search: text(search.search),
    categoryId: text(search.categoryId),
    subcategoryId: text(search.subcategoryId),
    additionalCategoryId: text(search.additionalCategoryId),
    busId: text(search.busId),
    schoolId: text(search.schoolId),
    city: text(search.city),
    role: text(search.role),
    boarding: text(search.boarding),
    arrival: text(search.arrival),
    submitted: text(search.submitted),
    expanded: expandedTableParam(search.expanded),
  };
}
