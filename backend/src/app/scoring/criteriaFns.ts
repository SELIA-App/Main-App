import type {
  CreateCriterionInput,
  Criterion,
  CriterionRepository,
  UpdateCriterionBody,
} from "../../core";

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

export function updateCriterionFn(
  payload: { id: string; input: UpdateCriterionBody },
  { criterionRepository }: Deps,
): Promise<Criterion | null> {
  return criterionRepository.update(payload.id, payload.input);
}

export function deleteCriterionFn(
  payload: { id: string },
  { criterionRepository }: Deps,
): Promise<void> {
  return criterionRepository.delete(payload.id);
}
