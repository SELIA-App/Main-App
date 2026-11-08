import {
  DomainError,
  type Category,
  type CategoryRepository,
  type CriterionRepository,
  type EventScoringConfigRepository,
  type PhaseRepository,
  type ScoreRepository,
  type SubcategoryRepository,
} from "../../core";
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
  subcategoryRepository: SubcategoryRepository;
  phaseRepository: PhaseRepository;
  criterionRepository: CriterionRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
  scoreRepository: ScoreRepository;
}

export interface CopyScoringConfigResult {
  phases: number;
  criteria: number;
  configs: number;
  /** Source categories with no same-named category in the target event. */
  skippedCategories: string[];
}

/**
 * Copies another event's scoring setup onto this one. Every event owns its
 * categories and grade groups, so they are matched by slug (then name) and the
 * ids are remapped. Phases are matched by slug; the criteria of each matched
 * category are replaced by the source's, and the per-scope settings upserted.
 *
 * Replacing criteria would drop scores, so the copy is only allowed while the
 * target event has none.
 */
export async function copyScoringConfigFn(
  { sourceEventId, targetEventId }: Payload,
  {
    categoryRepository,
    subcategoryRepository,
    phaseRepository,
    criterionRepository,
    eventScoringConfigRepository,
    scoreRepository,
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

  return { phases: sourcePhases.length, criteria, configs, skippedCategories };
}
