import type {
  CreatePhaseInput,
  Phase,
  PhaseRepository,
  UpdatePhaseBody,
} from "../../core";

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

export function deletePhaseFn(
  payload: { id: string },
  { phaseRepository }: Deps,
): Promise<void> {
  return phaseRepository.delete(payload.id);
}
