import {
  DomainError,
  type Category,
  type CategoryLabelRepository,
  type CategoryRepository,
  type CriterionRepository,
  type EventScoringConfigRepository,
  type ParticipationRepository,
  type PhaseRepository,
  type RegistrationRepository,
  type ScoreRepository,
  type SubcategoryRepository,
} from "../../core";
import { copyCategoryLabelsFn } from "../category/categoryLabelFns";
import {
  copiedCategorySettings,
  remapRequiredCategory,
} from "../category/copyCategorySettings";
import { setCategoryGroupingFn } from "./categoryGroupingFns";
import { upsertScoringConfigFn } from "./scoringConfigFns";

export class ScoringSetupHasScoresError extends DomainError {
  readonly status = 409 as const;

  constructor() {
    super(
      "В това събитие вече има въведени оценки, затова настройката не може да бъде копирана",
    );
  }
}

interface Payload {
  sourceEventId: string;
  targetEventId: string;
}

interface Dependencies {
  categoryRepository: CategoryRepository;
  categoryLabelRepository: CategoryLabelRepository;
  participationRepository: Pick<ParticipationRepository, "getAll">;
  subcategoryRepository: SubcategoryRepository;
  phaseRepository: PhaseRepository;
  criterionRepository: CriterionRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
  scoreRepository: ScoreRepository;
  registrationRepository: Pick<RegistrationRepository, "listByEvent">;
}

export interface CopyScoringConfigResult {
  phases: number;
  criteria: number;
  configs: number;
  /** Source categories with no same-named category in the target event. */
  skippedCategories: string[];
  /**
   * Categories of the target whose source requires a category that has no
   * counterpart in the target: the requirement is left empty.
   */
  skippedRequirements: string[];
}

/**
 * Copies another event's scoring setup onto this one. Every event owns its
 * categories and grade groups, so they are matched by slug (then name) and the
 * ids are remapped. Phases are matched by slug; the criteria of each matched
 * category are replaced by the source's, and the per-scope settings upserted.
 *
 * The category settings come along too: the group settings (individual or
 * group, the largest group, the deadline for forming groups) through the same
 * rule as editing them (the kind of a category with turned-in work cannot
 * change), and „само допълнителна“, hidden from public, the allowed roles and
 * the required category, which is pointed at the target's own category. The
 * labels („Етикети“) come along, matched by name; a target label in use is
 * never deleted.
 *
 * Replacing criteria would drop scores, so the copy is only allowed while the
 * target event has none.
 */
export async function copyScoringConfigFn(
  { sourceEventId, targetEventId }: Payload,
  {
    categoryRepository,
    categoryLabelRepository,
    participationRepository,
    subcategoryRepository,
    phaseRepository,
    criterionRepository,
    eventScoringConfigRepository,
    scoreRepository,
    registrationRepository,
  }: Dependencies,
): Promise<CopyScoringConfigResult> {
  const [
    sourceCategories,
    targetCategories,
    sourcePhases,
    targetPhases,
    sourceCriteria,
    targetCriteria,
    sourceConfigs,
  ] = await Promise.all([
    categoryRepository.listByEvent(sourceEventId),
    categoryRepository.listByEvent(targetEventId),
    phaseRepository.listByEvent(sourceEventId),
    phaseRepository.listByEvent(targetEventId),
    criterionRepository.listByEvent(sourceEventId),
    criterionRepository.listByEvent(targetEventId),
    eventScoringConfigRepository.listByEvent(sourceEventId),
  ]);

  if (targetCriteria.length > 0) {
    const scored = await scoreRepository.findOne([
      {
        field: "criterionId",
        operator: "in",
        value: targetCriteria.map((c) => c.id),
      },
    ]);
    if (scored) throw new ScoringSetupHasScoresError();
  }

  // Source category id → target category, matched by slug, then by name.
  const categoryMap = new Map<string, Category>();
  const skippedCategories: string[] = [];
  for (const source of sourceCategories) {
    const target =
      targetCategories.find((c) => c.slug === source.slug) ??
      targetCategories.find((c) => c.name === source.name);
    if (target) categoryMap.set(source.id, target);
    else skippedCategories.push(source.name);
  }

  // Source grade group id → target grade group id, by name within the category.
  const subcategoryMap = new Map<string, string>();
  for (const [sourceId, target] of categoryMap) {
    const [sourceGroups, targetGroups] = await Promise.all([
      subcategoryRepository.listByCategory(sourceId),
      subcategoryRepository.listByCategory(target.id),
    ]);
    for (const group of sourceGroups) {
      const match = targetGroups.find((g) => g.name === group.name);
      if (match) subcategoryMap.set(group.id, match.id);
    }
  }
  // undefined = the scope doesn't exist in the target event.
  const mapScope = (categoryId: string, subcategoryId: string | null) => {
    const category = categoryMap.get(categoryId);
    if (!category) return undefined;
    if (subcategoryId === null) return { categoryId: category.id, subcategoryId: null };
    const subcategory = subcategoryMap.get(subcategoryId);
    return subcategory ? { categoryId: category.id, subcategoryId: subcategory } : undefined;
  };

  // Phases first so criteria can point at the target's phase rows.
  const phaseIdMap = new Map<string, string>();
  for (const phase of sourcePhases) {
    const fields = { name: phase.name, order: phase.order, topNOnly: phase.topNOnly };
    const existing = targetPhases.find((p) => p.slug === phase.slug);
    const saved = existing
      ? ((await phaseRepository.update(existing.id, fields)) ?? existing)
      : await phaseRepository.create({ eventId: targetEventId, slug: phase.slug, ...fields });
    phaseIdMap.set(phase.id, saved.id);
  }

  const replacedCategoryIds = new Set([...categoryMap.values()].map((c) => c.id));
  for (const criterion of targetCriteria) {
    if (replacedCategoryIds.has(criterion.categoryId)) {
      await criterionRepository.delete(criterion.id);
    }
  }

  let criteria = 0;
  for (const criterion of sourceCriteria) {
    const scope = mapScope(criterion.categoryId, criterion.subcategoryId);
    if (!scope) continue;
    await criterionRepository.create({
      eventId: targetEventId,
      ...scope,
      phaseId: criterion.phaseId
        ? (phaseIdMap.get(criterion.phaseId) ?? null)
        : null,
      name: criterion.name,
      maxPoints: criterion.maxPoints,
      isAutomatic: criterion.isAutomatic,
      position: criterion.position,
    });
    criteria++;
  }

  let configs = 0;
  for (const config of sourceConfigs) {
    const scope = mapScope(config.categoryId, config.subcategoryId);
    if (!scope) continue;
    await upsertScoringConfigFn(
      {
        eventId: targetEventId,
        ...scope,
        pointStep: config.pointStep,
        maxExaminers: config.maxExaminers,
        topN: config.topN,
      },
      { eventScoringConfigRepository, categoryRepository },
    );
    configs++;
  }

  // Last: the group kind may not be changed while a group category still has
  // subcategory criteria or settings, and the copy above has replaced them.
  const skippedRequirements: string[] = [];
  for (const [sourceId, target] of categoryMap) {
    const source = sourceCategories.find((c) => c.id === sourceId)!;
    // The forming deadline stays the target's: another edition's date would
    // leave group forming only to the scoring admin.
    const {
      isGroup,
      maxGroupSize,
      groupFormingDeadline: _sourceDeadline,
      ...flags
    } = copiedCategorySettings(source);
    const flagsChanged =
      flags.additionalOnly !== target.additionalOnly ||
      flags.hiddenFromPublic !== target.hiddenFromPublic ||
      JSON.stringify(flags.allowedRoles) !== JSON.stringify(target.allowedRoles);
    if (flagsChanged) await categoryRepository.update(target.id, flags);
    if (isGroup !== target.isGroup || maxGroupSize !== target.maxGroupSize) {
      await setCategoryGroupingFn(
        {
          eventId: targetEventId,
          categoryId: target.id,
          body: {
            isGroup,
            maxGroupSize,
            groupFormingDeadline: target.groupFormingDeadline?.toISOString() ?? null,
          },
        },
        {
          categoryRepository,
          registrationRepository,
          criterionRepository,
          eventScoringConfigRepository,
        },
      );
    }
    await copyCategoryLabelsFn(
      { sourceCategoryId: sourceId, targetCategoryId: target.id },
      { categoryLabelRepository, participationRepository },
    );
    const { dropped } = await remapRequiredCategory(
      source,
      target,
      categoryMap,
      categoryRepository,
    );
    if (dropped) skippedRequirements.push(target.name);
  }

  return {
    phases: sourcePhases.length,
    criteria,
    configs,
    skippedCategories,
    skippedRequirements,
  };
}
