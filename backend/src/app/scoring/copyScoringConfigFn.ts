import type {
  CriterionRepository,
  EventScoringConfigRepository,
  PhaseRepository,
} from "../../core";

interface Payload {
  sourceEventId: string;
  targetEventId: string;
}

interface Dependencies {
  phaseRepository: PhaseRepository;
  criterionRepository: CriterionRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
}

export interface CopyScoringConfigResult {
  phases: number;
  criteria: number;
  configs: number;
}

/**
 * Clones an event's scoring setup (phases, criteria, per-scope config) onto
 * another event. Categories/subcategories belong to the shared EventType, so
 * their ids carry over unchanged; only phase ids are remapped to the freshly
 * created target phases. This is the "copy from last year" helper the
 * Event-as-edition model needs.
 */
export async function copyScoringConfigFn(
  { sourceEventId, targetEventId }: Payload,
  {
    phaseRepository,
    criterionRepository,
    eventScoringConfigRepository,
  }: Dependencies,
): Promise<CopyScoringConfigResult> {
  const [sourcePhases, sourceCriteria, sourceConfigs] = await Promise.all([
    phaseRepository.listByEvent(sourceEventId),
    criterionRepository.listByEvent(sourceEventId),
    eventScoringConfigRepository.listByEvent(sourceEventId),
  ]);

  // Phases first so we can remap criterion.phaseId to the new phase rows.
  const phaseIdMap = new Map<string, string>();
  for (const phase of sourcePhases) {
    const created = await phaseRepository.create({
      eventId: targetEventId,
      slug: phase.slug,
      name: phase.name,
      order: phase.order,
      topNOnly: phase.topNOnly,
    });
    phaseIdMap.set(phase.id, created.id);
  }

  for (const criterion of sourceCriteria) {
    await criterionRepository.create({
      eventId: targetEventId,
      categoryId: criterion.categoryId,
      subcategoryId: criterion.subcategoryId,
      phaseId: criterion.phaseId
        ? (phaseIdMap.get(criterion.phaseId) ?? null)
        : null,
      name: criterion.name,
      maxPoints: criterion.maxPoints,
      isAutomatic: criterion.isAutomatic,
      position: criterion.position,
    });
  }

  for (const config of sourceConfigs) {
    await eventScoringConfigRepository.create({
      eventId: targetEventId,
      categoryId: config.categoryId,
      subcategoryId: config.subcategoryId,
      pointStep: config.pointStep,
      maxExaminers: config.maxExaminers,
      topN: config.topN,
    });
  }

  return {
    phases: sourcePhases.length,
    criteria: sourceCriteria.length,
    configs: sourceConfigs.length,
  };
}
