/**
 * A scoring criterion. `computed` criteria are auto-scored (e.g. correctness);
 * non-computed ones need manual jury input. `minScore` is an optional threshold.
 */
export interface ScoreCriterion {
  label: string;
  maxPoints: number;
  computed: boolean;
  minScore?: number | null;
}

export interface ScoreTemplate {
  criteria: ScoreCriterion[];
}

export interface CategoryDto {
  id: string;
  // Owned by a type (default template) or an event (per-event copy) — one is set.
  eventTypeId: string | null;
  eventId: string | null;
  name: string;
  slug: string;
  scoreTemplate: ScoreTemplate | null;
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
