import {
  DomainError,
  type CreateCriterionInput,
  type Criterion,
  type CriterionRepository,
  type ScoreRepository,
  type UpdateCriterionBody,
} from "../../core";

export class CriterionHasScoresError extends DomainError {
  readonly status = 409 as const;

  constructor(
    message = "Критерият има въведени оценки и не може да бъде изтрит",
  ) {
    super(message);
  }
}

interface Deps {
  criterionRepository: CriterionRepository;
}

export function listCriteriaFn(
  payload: { eventId: string; categoryId?: string },
  { criterionRepository }: Deps,
): Promise<Criterion[]> {
  return payload.categoryId
    ? criterionRepository.listByEventCategory(payload.eventId, payload.categoryId)
    : criterionRepository.listByEvent(payload.eventId);
}

export function createCriterionFn(
  input: CreateCriterionInput,
  { criterionRepository }: Deps,
): Promise<Criterion> {
  return criterionRepository.create(input);
}

interface UpdateCriterionDeps {
  criterionRepository: CriterionRepository;
  scoreRepository?: ScoreRepository;
}

export async function updateCriterionFn(
  payload: { id: string; input: UpdateCriterionBody },
  dependencies: UpdateCriterionDeps,
): Promise<Criterion | null> {
  const { criterionRepository, scoreRepository } = dependencies;
  const current = await criterionRepository.get(payload.id);
  if (!current) return null;

  if (
    payload.input.maxPoints !== undefined &&
    payload.input.maxPoints !== current.maxPoints &&
    scoreRepository
  ) {
    const scores = await scoreRepository.getAll({
      constraints: [{ field: "criterionId", operator: "eq", value: payload.id }],
    });
    if (scores.length > 0) {
      throw new CriterionHasScoresError(
        "Критерият има въведени оценки и точките му не могат да бъдат променяни",
      );
    }
  }

  return criterionRepository.update(payload.id, payload.input);
}

export async function deleteCriterionFn(
  payload: { id: string },
  {
    criterionRepository,
    scoreRepository,
  }: {
    criterionRepository: CriterionRepository;
    scoreRepository: ScoreRepository;
  },
): Promise<void> {
  const scores = await scoreRepository.getAll({
    constraints: [{ field: "criterionId", operator: "eq", value: payload.id }],
  });
  if (scores.length > 0) {
    throw new CriterionHasScoresError();
  }
  await criterionRepository.delete(payload.id);
}
