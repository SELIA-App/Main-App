import {
  DomainError,
  type CreatePhaseInput,
  type CriterionRepository,
  type Event,
  type EventRepository,
  type Phase,
  type PhaseRepository,
  type ScoreRepository,
  type UpdatePhaseBody,
} from "../../core";

export class PhaseHasScoresError extends DomainError {
  readonly status = 409 as const;

  constructor(message = "Фазата съдържа въведени оценки и не може да бъде изтрита") {
    super(message);
  }
}

export class CurrentScoringPhaseInvalidError extends DomainError {
  readonly status = 400 as const;

  constructor() {
    super("Избраният етап не принадлежи на това състезание");
  }
}

interface Deps {
  phaseRepository: PhaseRepository;
}

export function listPhasesFn(
  payload: { eventId: string },
  { phaseRepository }: Deps,
): Promise<Phase[]> {
  return phaseRepository.listByEvent(payload.eventId);
}

export function createPhaseFn(
  input: CreatePhaseInput,
  { phaseRepository }: Deps,
): Promise<Phase> {
  return phaseRepository.create(input);
}

export function updatePhaseFn(
  payload: { id: string; input: UpdatePhaseBody },
  { phaseRepository }: Deps,
): Promise<Phase | null> {
  return phaseRepository.update(payload.id, payload.input);
}

export async function deletePhaseFn(
  payload: { id: string },
  {
    phaseRepository,
    criterionRepository,
    scoreRepository,
  }: {
    phaseRepository: PhaseRepository;
    criterionRepository: CriterionRepository;
    scoreRepository: ScoreRepository;
  },
): Promise<void> {
  const criteria = await criterionRepository.getAll({
    constraints: [{ field: "phaseId", operator: "eq", value: payload.id }],
  });
  if (criteria.length > 0) {
    const criterionIds = criteria.map((c) => c.id);
    const scores = await scoreRepository.getAll({
      constraints: [{ field: "criterionId", operator: "in", value: criterionIds }],
    });
    if (scores.length > 0) {
      throw new PhaseHasScoresError();
    }
  }
  await phaseRepository.delete(payload.id);
}

/**
 * Sets the event's current scoring phase (`null`: no phase). The phase must
 * belong to the event. Null when the event does not exist.
 */
export async function setCurrentPhaseFn(
  payload: { eventId: string; phaseId: string | null },
  dependencies: Deps & { eventRepository: EventRepository },
): Promise<Event | null> {
  if (payload.phaseId) {
    const phase = await dependencies.phaseRepository.get(payload.phaseId);
    if (!phase || phase.eventId !== payload.eventId) {
      throw new CurrentScoringPhaseInvalidError();
    }
  }
  return dependencies.eventRepository.update(payload.eventId, {
    currentPhaseId: payload.phaseId,
  });
}
