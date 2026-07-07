import type {
  CategoryRepository,
  EventRepository,
  JuryAssignment,
  JuryAssignmentRepository,
  RegistrationRepository,
  Score,
  ScoreRepository,
  SubcategoryRepository,
} from "../../core";

/** Where the caller stands on a participant: nothing, a draft, or finished. */
export type ScoringState = "todo" | "draft" | "finished";

export interface ScoringQueueParticipant {
  registrationId: string;
  code: string;
  categoryId: string | null;
  categoryName: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  state: ScoringState;
}

export interface ScoringQueueEvent {
  eventId: string;
  eventName: string;
  eventSlug: string;
  participants: ScoringQueueParticipant[];
}

export interface ScoringQueue {
  events: ScoringQueueEvent[];
}

interface Deps {
  juryAssignmentRepository: JuryAssignmentRepository;
  registrationRepository: RegistrationRepository;
  scoreRepository: ScoreRepository;
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
}

/** A registration is in a jury member's scope if one of their assignments matches
 * its category and either covers the whole category or its exact subcategory. */
function matches(
  assignments: JuryAssignment[],
  categoryId: string | null,
  subcategoryId: string | null,
): boolean {
  return assignments.some(
    (a) =>
      a.categoryId === categoryId &&
      (a.subcategoryId === null || a.subcategoryId === subcategoryId),
  );
}

function stateOf(myScores: Score[]): ScoringState {
  if (myScores.length === 0) return "todo";
  return myScores.every((s) => s.isFinished) ? "finished" : "draft";
}

/**
 * The caller's scoring queue: every participant they are assigned to score,
 * grouped by event, annotated with their own progress. Judges identify
 * participants by code (blind scoring) — no names are resolved here.
 */
export async function getMyScoringQueueFn(
  payload: { jurySubject: string },
  deps: Deps,
): Promise<ScoringQueue> {
  const assignments = await deps.juryAssignmentRepository.listBySubject(
    payload.jurySubject,
  );

  const byEvent = new Map<string, JuryAssignment[]>();
  for (const a of assignments) {
    const list = byEvent.get(a.eventId) ?? [];
    list.push(a);
    byEvent.set(a.eventId, list);
  }

  const categoryNames = new Map<string, string | null>();
  const subcategoryNames = new Map<string, string | null>();
  const events: ScoringQueueEvent[] = [];

  for (const [eventId, group] of byEvent) {
    const event = await deps.eventRepository.get(eventId);
    if (!event) continue;

    const registrations = await deps.registrationRepository.listByEvent(
      eventId,
    );
    const inScope = registrations.filter((r) =>
      matches(group, r.categoryId, r.subcategoryId),
    );
    if (inScope.length === 0) continue;

    const scores = await deps.scoreRepository.listByRegistrationIds(
      inScope.map((r) => r.id),
    );
    const mineByReg = new Map<string, Score[]>();
    for (const s of scores) {
      if (s.jurySubject !== payload.jurySubject || s.source !== "jury") continue;
      const list = mineByReg.get(s.registrationId) ?? [];
      list.push(s);
      mineByReg.set(s.registrationId, list);
    }

    const participants: ScoringQueueParticipant[] = [];
    for (const r of inScope) {
      let categoryName: string | null = null;
      if (r.categoryId) {
        if (!categoryNames.has(r.categoryId)) {
          const c = await deps.categoryRepository.get(r.categoryId);
          categoryNames.set(r.categoryId, c?.name ?? null);
        }
        categoryName = categoryNames.get(r.categoryId) ?? null;
      }
      let subcategoryName: string | null = null;
      if (r.subcategoryId) {
        if (!subcategoryNames.has(r.subcategoryId)) {
          const s = await deps.subcategoryRepository.get(r.subcategoryId);
          subcategoryNames.set(r.subcategoryId, s?.name ?? null);
        }
        subcategoryName = subcategoryNames.get(r.subcategoryId) ?? null;
      }

      participants.push({
        registrationId: r.id,
        code: r.code,
        categoryId: r.categoryId,
        categoryName,
        subcategoryId: r.subcategoryId,
        subcategoryName,
        state: stateOf(mineByReg.get(r.id) ?? []),
      });
    }

    events.push({
      eventId,
      eventName: event.name,
      eventSlug: event.slug,
      participants,
    });
  }

  return { events };
}
