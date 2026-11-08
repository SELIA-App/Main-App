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

/** A category's label („Етикет“): a choice at registration that only helps the jury form groups. */
export interface CategoryLabelDto {
  id: string;
  name: string;
  sortOrder: number;
}

/** One entry of the full list saved for a category's labels: with an `id` it renames/moves that label, without it adds one. */
export interface CategoryLabelInput {
  id?: string;
  name: string;
}

export interface CategoryDto {
  id: string;
  // Owned by a type (default template) or an event (per-event copy) — one is set.
  eventTypeId: string | null;
  eventId: string | null;
  name: string;
  slug: string;
  /** Scored by Participant group: each juror scores the group once, every member gets those scores. */
  isGroup: boolean;
  /** The most members a group may have; null: no limit. */
  maxGroupSize: number | null;
  /** Until when groups can be formed and changed (ISO); after it the scoring admin only. */
  groupFormingDeadline: string | null;
  /** Only added to someone by staff; never offered as a main category. */
  additionalOnly: boolean;
  /** Left out of the public statistics. */
  hiddenFromPublic: boolean;
  /** Roles that may take part; null: no restriction. */
  allowedRoles: string[] | null;
  /** Only for those who also take part in this category; null: anyone. */
  requiresCategoryId: string | null;
  criteria: ScoreCriterion[];
  /** The labels to choose from at registration, in shown order; empty when it has none. */
  labels: CategoryLabelDto[];
  createdAt: string;
  updatedAt: string;
}

/** Body of `PUT …/categories/:categoryId/grouping` (Оценяване → Настройка). */
export interface CategoryGroupingInput {
  isGroup: boolean;
  maxGroupSize: number | null;
  groupFormingDeadline: string | null;
}

// Cycle categories through the five brand colors.
export const CATEGORY_COLORS = [
  "var(--brand-blue)",
  "var(--brand-red)",
  "var(--brand-green)",
  "var(--brand-gold)",
  "var(--brand-purple)",
] as const;
