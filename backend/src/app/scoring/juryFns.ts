import type {
  CreateJuryAssignmentBody,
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

/**
 * Assigns jury members to scopes, one or many at once. An assignment that
 * already exists (or repeats an earlier one in the list) is not made twice;
 * the result lists every requested assignment, in order.
 */
export async function assignJuryFn(
  input: { eventId: string; assignments: CreateJuryAssignmentBody[] },
  { juryAssignmentRepository }: Deps,
): Promise<JuryAssignment[]> {
  const keyOf = (a: CreateJuryAssignmentBody) =>
    [a.jurySubject, a.categoryId, a.subcategoryId ?? "", a.phaseId ?? ""].join("|");
  const byKey = new Map(
    (await juryAssignmentRepository.listByEvent(input.eventId)).map((a) => [keyOf(a), a]),
  );
  const result: JuryAssignment[] = [];
  for (const assignment of input.assignments) {
    const key = keyOf(assignment);
    let row = byKey.get(key);
    if (!row) {
      row = await juryAssignmentRepository.create({
        ...assignment,
        eventId: input.eventId,
      });
      byKey.set(key, row);
    }
    result.push(row);
  }
  return result;
}

export function removeJuryAssignmentFn(
  payload: { id: string },
  { juryAssignmentRepository }: Deps,
): Promise<void> {
  return juryAssignmentRepository.delete(payload.id);
}
