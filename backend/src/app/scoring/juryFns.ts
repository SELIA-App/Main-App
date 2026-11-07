import type {
  CreateJuryAssignmentBody,
  JuryAssignment,
  JuryAssignmentRepository,
  ParticipantDirectory,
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

/** Who an assignment names, and whether they still hold the juror's permission. */
export interface AssignedJuror {
  subject: string;
  name: string | null;
  email: string | null;
  username: string | null;
  /** Their role grants `scoring:jury`; without it they cannot score. */
  isJuror: boolean;
}

/**
 * Everyone the event's assignments name, with their name from the directory
 * and whether their role still grants `scoring:jury` (an account whose role
 * was taken away is not among the judges, but its assignments stay).
 */
export async function listAssignedJurorsFn(
  assignments: JuryAssignment[],
  deps: {
    participantDirectory: Pick<
      ParticipantDirectory,
      "listByScope" | "ensureAllIds" | "findById"
    >;
  },
): Promise<AssignedJuror[]> {
  const subjects = [...new Set(assignments.map((a) => a.jurySubject))];
  if (subjects.length === 0) return [];
  const judges = new Map(
    (await deps.participantDirectory.listByScope("scoring:jury")).map((u) => [
      u.id,
      u,
    ]),
  );
  const others = subjects.filter((subject) => !judges.has(subject));
  if (others.length > 0) await deps.participantDirectory.ensureAllIds(others);
  return Promise.all(
    subjects.map(async (subject) => {
      const profile =
        judges.get(subject) ??
        (await deps.participantDirectory.findById(subject).catch(() => null));
      return {
        subject,
        name: profile?.name ?? null,
        email: profile?.email ?? null,
        username: profile?.username ?? null,
        isJuror: judges.has(subject),
      };
    }),
  );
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
