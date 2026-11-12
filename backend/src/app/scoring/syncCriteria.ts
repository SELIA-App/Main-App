import {
  CriterionNameTakenError,
  DomainError,
  type CategoryRepository,
  type Criterion,
  type CriterionRepository,
  type PhaseRepository,
  type ScoreCriterion,
  type ScoreRepository,
} from "../../core";
import { CriterionHasScoresError } from "./criteriaFns";

interface Deps {
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  phaseRepository: PhaseRepository;
  scoreRepository?: ScoreRepository;
}

/** A criterion names a phase that isn't one of its event's, or repeats a label + phase. */
export class CriterionInvalidError extends DomainError {
  readonly status = 400 as const;

  constructor(message: string) {
    super(message);
  }
}

/** Label + phase: the same label may appear once per phase. */
const identity = (label: string, phaseId: string | null) =>
  `${phaseId ?? ""}\u0000${label}`;

/**
 * Criterion identity is the label + phase within an (event, category). Renaming
 * a label or moving it to another phase is treated as remove+add (its scores
 * are dropped by cascade); adjusting points or the auto/jury flag preserves the
 * row and its scores.
 */
export async function syncCriteriaFn(
  { eventId, categoryId, criteria }: { eventId: string | null; categoryId: string; criteria: ScoreCriterion[] },
  { criterionRepository, phaseRepository, scoreRepository }: Deps,
): Promise<Criterion[]> {
  const keys = criteria.map((c) => identity(c.label, c.phaseId));
  // A name is taken once per category + age group, across phases (the
  // criteria_name_unique index); the template has no age group here.
  const names = criteria.map((c) => c.label.trim().toLowerCase());
  if (new Set(names).size !== names.length) {
    throw new CriterionNameTakenError(
      "Имената на критериите трябва да са различни в рамките на категорията",
    );
  }
  if (criteria.some((c) => c.phaseId !== null)) {
    const phaseIds = new Set(
      eventId ? (await phaseRepository.listByEvent(eventId)).map((p) => p.id) : [],
    );
    const stray = criteria.find((c) => c.phaseId !== null && !phaseIds.has(c.phaseId));
    if (stray) {
      throw new CriterionInvalidError(
        `Етапът на критерия „${stray.label}“ не е от това състезание`,
      );
    }
  }

  const existing = await criterionRepository.listByEventCategory(
    eventId,
    categoryId,
  );

  const byKey = new Map(existing.map((c) => [identity(c.name, c.phaseId), c]));
  const templateKeys = new Set(keys);

  // Remove criteria no longer in the template (rejects if scores exist). Done
  // before the upserts so a name freed here can be taken again in another phase.
  for (const criterion of existing) {
    if (!templateKeys.has(identity(criterion.name, criterion.phaseId))) {
      if (scoreRepository) {
        const scores = await scoreRepository.getAll({
          constraints: [{ field: "criterionId", operator: "eq", value: criterion.id }],
        });
        if (scores.length > 0) {
          throw new CriterionHasScoresError(
            `Критерият "${criterion.name}" има въведени оценки и не може да бъде премахнат`,
          );
        }
      }
      await criterionRepository.delete(criterion.id);
    }
  }

  // Upsert each template criterion (keyed by label + phase).
  for (const [index, crit] of criteria.entries()) {
    const current = byKey.get(identity(crit.label, crit.phaseId));
    if (current) {
      if (
        current.maxPoints !== crit.maxPoints ||
        current.isAutomatic !== crit.computed ||
        current.position !== index
      ) {
        if (current.maxPoints !== crit.maxPoints && scoreRepository) {
          const scores = await scoreRepository.getAll({
            constraints: [{ field: "criterionId", operator: "eq", value: current.id }],
          });
          if (scores.length > 0) {
            throw new CriterionHasScoresError(
              `Критерият "${current.name}" има въведени оценки и точките му не могат да бъдат променяни`,
            );
          }
        }
        await criterionRepository.update(current.id, {
          maxPoints: crit.maxPoints,
          isAutomatic: crit.computed,
          position: index,
        });
      }
    } else {
      await criterionRepository.create({
        eventId,
        categoryId,
        subcategoryId: null,
        phaseId: crit.phaseId,
        name: crit.label,
        maxPoints: crit.maxPoints,
        isAutomatic: crit.computed,
        position: index,
      });
    }
  }

  return criterionRepository.listByEventCategory(eventId, categoryId);
}

export class EventCategoryNotFoundError extends DomainError {
  readonly status = 404 as const;

  constructor() {
    super("Категорията не е намерена в това събитие");
  }
}

/**
 * Replaces an event category's criteria with `criteria` (in order). Rows are
 * kept by label + phase, so scores survive a reorder or an auto/jury flip; see
 * {@link syncCriteriaFn}.
 */
export async function setEventCategoryCriteriaFn(
  payload: { eventId: string; categoryId: string; criteria: ScoreCriterion[] },
  dependencies: {
    categoryRepository: CategoryRepository;
    criterionRepository: CriterionRepository;
    phaseRepository: PhaseRepository;
    scoreRepository: ScoreRepository;
  },
): Promise<ScoreCriterion[]> {
  const category = await dependencies.categoryRepository.get(payload.categoryId);
  if (!category || category.eventId !== payload.eventId) {
    throw new EventCategoryNotFoundError();
  }
  const criteria = await syncCriteriaFn(payload, dependencies);
  return criteria.map((c) => ({
    label: c.name,
    maxPoints: c.maxPoints,
    computed: c.isAutomatic,
    phaseId: c.phaseId,
  }));
}
