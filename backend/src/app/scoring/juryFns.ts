import type {
  CreateJuryAssignmentInput,
  JuryAssignment,
  JuryAssignmentRepository,
} from "../../core";

interface Deps {
  juryAssignmentRepository: JuryAssignmentRepository;
}

export function listJuryAssignmentsFn(
  payload: { eventId: string },
  { juryAssignmentRepository }: Deps,
): Promise<JuryAssignment[]> {
  return juryAssignmentRepository.listByEvent(payload.eventId);
}

/** Assign a jury member to a scope; idempotent on an identical scope. */
export async function assignJuryFn(
  input: CreateJuryAssignmentInput,
  { juryAssignmentRepository }: Deps,
): Promise<JuryAssignment> {
  const existing = await juryAssignmentRepository.listByJury(
    input.eventId,
    input.jurySubject,
  );
  const duplicate = existing.find(
    (a) =>
      a.categoryId === input.categoryId &&
      (a.subcategoryId ?? null) === (input.subcategoryId ?? null) &&
      (a.phaseId ?? null) === (input.phaseId ?? null),
  );
  if (duplicate) return duplicate;
  return juryAssignmentRepository.create(input);
}

export function removeJuryAssignmentFn(
  payload: { id: string },
  { juryAssignmentRepository }: Deps,
): Promise<void> {
  return juryAssignmentRepository.delete(payload.id);
}
