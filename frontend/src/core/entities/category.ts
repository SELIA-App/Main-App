/**
 * A scoring criterion. `computed` criteria are auto-scored (e.g. correctness);
 * non-computed ones need manual jury input. `phaseId` ties it to one phase of
 * the event (null: every phase).
 */
export interface ScoreCriterion {
  label: string;
  maxPoints: number;
  computed: boolean;
  phaseId: string | null;
}

export interface CategoryDto {
  id: string;
  // Owned by a type (default template) or an event (per-event copy) — one is set.
  eventTypeId: string | null;
  eventId: string | null;
  name: string;
  slug: string;
  criteria: ScoreCriterion[];
  createdAt: string;
  updatedAt: string;
}

// Cycle categories through the five brand colors.
export const CATEGORY_COLORS = [
  "var(--brand-blue)",
  "var(--brand-red)",
  "var(--brand-green)",
  "var(--brand-gold)",
  "var(--brand-purple)",
] as const;
