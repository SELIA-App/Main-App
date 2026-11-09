import {
  MAIN_CATEGORY_CHANGE_CODE,
  type AffectedParticipationRow,
  type MainCategoryChangeIssues,
} from "../../core/entities/participation.ts";
import type { AdditionalCategoryChangeDto } from "../../core/entities/live-changes.ts";

export const TURNED_IN_REASON = "Предадена е – първо се отменя предаването";
export const MAIN_REASON = "Основната категория се сменя от формата";

/** The `issues` of the 409 for a main category change, or null for any other error. */
export function mainCategoryChangeIssues(
  error: unknown,
): MainCategoryChangeIssues | null {
  if (!error || typeof error !== "object") return null;
  const e = error as { status?: unknown; issues?: unknown };
  if (e.status !== 409 || !e.issues || typeof e.issues !== "object") return null;
  const issues = e.issues as Partial<MainCategoryChangeIssues>;
  if (
    issues.code !== MAIN_CATEGORY_CHANGE_CODE ||
    !Array.isArray(issues.participations) ||
    !Array.isArray(issues.affectedParticipationIds)
  ) {
    return null;
  }
  return issues as MainCategoryChangeIssues;
}

/** Why an additional participation cannot be removed, or null when it can. */
export function removalBlockedReason(p: {
  isMain: boolean;
  turnedInAt: string | null;
}): string | null {
  if (p.isMain) return MAIN_REASON;
  if (p.turnedInAt) return TURNED_IN_REASON;
  return null;
}

export interface ChangeDialogRow extends AffectedParticipationRow {
  /** Affected and may be removed: the user chooses. */
  removable: boolean;
  /** Affected but cannot be removed: stops the change. */
  blockedReason: string | null;
}

/** All the person's participations, main first, with what may be done to each. */
export function changeDialogRows(issues: MainCategoryChangeIssues): ChangeDialogRow[] {
  const affected = new Set(issues.affectedParticipationIds);
  return [...issues.participations]
    .map((p) => {
      const isAffected = p.affected || affected.has(p.id);
      const reason = isAffected ? removalBlockedReason(p) : null;
      return {
        ...p,
        affected: isAffected,
        removable: isAffected && reason === null,
        blockedReason: reason,
      };
    })
    .sort((a, b) => Number(b.isMain) - Number(a.isMain));
}

/** The affected ones that are preselected: every one that may be removed. */
export function defaultRemovals(rows: ChangeDialogRow[]): string[] {
  return rows.filter((r) => r.removable).map((r) => r.id);
}

/** Whether the change can go on: no affected participation is stuck. */
export function canProceed(rows: ChangeDialogRow[]): boolean {
  return !rows.some((r) => r.affected && !r.removable);
}

/** The ids to send: only chosen ones that really may be removed. */
export function removalsToSend(rows: ChangeDialogRow[], chosen: string[]): string[] {
  const picked = new Set(chosen);
  return rows.filter((r) => r.removable && picked.has(r.id)).map((r) => r.id);
}

/**
 * Whether a participant row fits a search by code or name (every word must
 * appear) and, when given, is in that category, main or additional.
 */
export function matchesParticipant(
  row: {
    basics: {
      code: string;
      name: string | null;
      categoryId: string | null;
      additionalCategories: { categoryId: string }[];
    };
  },
  search: string,
  categoryId: string | undefined,
): boolean {
  const { code, name, categoryId: mainId, additionalCategories } = row.basics;
  const haystack = `${code} ${name ?? ""}`.toLowerCase();
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (
    tokens.every((token) => haystack.includes(token)) &&
    (!categoryId ||
      mainId === categoryId ||
      additionalCategories.some((c) => c.categoryId === categoryId))
  );
}

type AdditionalCategoryRow = {
  id: string;
  basics: {
    categoryId: string | null;
    additionalCategories: { participationId: string; categoryId: string; name: string }[];
  };
};

/**
 * Folds polled changes into the list of the „Допълнителни категории“ screen.
 * Someone the list does not have, or one cancelled since, asks for a reload.
 * `changed` names only the rows that actually differ.
 */
export function applyAdditionalCategoryChanges<R extends AdditionalCategoryRow>(
  rows: R[],
  changes: AdditionalCategoryChangeDto[],
): { reload: boolean; rows: R[]; changed: string[] } {
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (changes.some((c) => byId.has(c.registrationId) !== c.active)) {
    return { reload: true, rows, changed: [] };
  }
  const next = new Map<string, R>();
  for (const change of changes) {
    const row = byId.get(change.registrationId);
    if (
      !row ||
      (row.basics.categoryId === change.categoryId &&
        JSON.stringify(row.basics.additionalCategories) ===
          JSON.stringify(change.additionalCategories))
    ) {
      continue;
    }
    next.set(row.id, {
      ...row,
      basics: {
        ...row.basics,
        categoryId: change.categoryId,
        additionalCategories: change.additionalCategories,
      },
    });
  }
  return {
    reload: false,
    rows: next.size ? rows.map((row) => next.get(row.id) ?? row) : rows,
    changed: [...next.keys()],
  };
}

/** Main-category choices: no additional-only ones, except the person's current one. */
export function mainCategoryChoices<
  C extends { id: string; additionalOnly: boolean },
>(categories: C[], currentCategoryId: string | null | undefined): C[] {
  return categories.filter((c) => !c.additionalOnly || c.id === currentCategoryId);
}
