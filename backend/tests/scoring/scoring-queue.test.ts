import { describe, expect, test } from "bun:test";
import { getMyScoringQueueFn } from "../../src/app/scoring/scoringQueueFns";
import type {
  Category,
  CategoryRepository,
  Criterion,
  CriterionRepository,
  Event,
  EventRepository,
  EventScoringConfig,
  EventScoringConfigRepository,
  JuryAssignment,
  JuryAssignmentRepository,
  Phase,
  PhaseRepository,
  Registration,
  RegistrationRepository,
  Score,
  ScoreRepository,
  Subcategory,
  SubcategoryRepository,
} from "../../src/core";

const assignment = (
  categoryId: string,
  subcategoryId: string | null,
): JuryAssignment =>
  ({
    eventId: "e1",
    categoryId,
    subcategoryId,
    phaseId: null,
  }) as unknown as JuryAssignment;

const reg = (
  id: string,
  code: string,
  categoryId: string | null,
  subcategoryId: string | null,
  turnedInAt: Date | null = new Date("2026-01-01T00:00:00Z"),
): Registration =>
  ({
    id,
    code,
    eventId: "e1",
    categoryId,
    subcategoryId,
    turnedInAt,
  }) as unknown as Registration;

const score = (
  registrationId: string,
  jurySubject: string,
  isFinished: boolean,
): Score =>
  ({
    registrationId,
    criterionId: "c1",
    jurySubject,
    value: 5,
    isFinished,
    source: "jury",
  }) as unknown as Score;

function makeDeps(opts: {
  assignments: JuryAssignment[];
  registrations: Registration[];
  scores: Score[];
  currentPhase?: Phase;
  topN?: number | null;
  maxExaminers?: number;
}) {
  return {
    juryAssignmentRepository: {
      listBySubject: async () => opts.assignments,
    } as unknown as JuryAssignmentRepository,
    registrationRepository: {
      listByEvent: async () => opts.registrations,
    } as unknown as RegistrationRepository,
    scoreRepository: {
      listByRegistrationIds: async (ids: string[]) =>
        opts.scores.filter((s) => ids.includes(s.registrationId)),
    } as unknown as ScoreRepository,
    eventRepository: {
      get: async () =>
        ({
          id: "e1",
          name: "Event 1",
          slug: "event-1",
          currentPhaseId: opts.currentPhase?.id ?? "phase-1",
        }) as unknown as Event,
    } as unknown as EventRepository,
    phaseRepository: {
      get: async () =>
        opts.currentPhase ??
        ({
          id: "phase-1",
          name: "Final phase",
          order: 1,
          topNOnly: false,
        } as unknown as Phase),
      listByEvent: async () => (opts.currentPhase ? [opts.currentPhase] : []),
    } as unknown as PhaseRepository,
    criterionRepository: {
      listByEventCategory: async () => [
        {
          id: "c1",
          subcategoryId: null,
          phaseId: null,
          isAutomatic: false,
        } as unknown as Criterion,
      ],
    } as unknown as CriterionRepository,
    eventScoringConfigRepository: {
      findScope: async (
        _eventId: string,
        _categoryId: string,
        subcategoryId: string | null,
      ) =>
        subcategoryId === null
          ? ({
              maxExaminers: opts.maxExaminers ?? 2,
              topN: opts.topN ?? null,
            } as EventScoringConfig)
          : null,
    } as unknown as EventScoringConfigRepository,
    categoryRepository: {
      get: async (id: string) =>
        ({ id, name: `cat-${id}` }) as unknown as Category,
    } as unknown as CategoryRepository,
    subcategoryRepository: {
      get: async (id: string) =>
        ({ id, name: `sub-${id}` }) as unknown as Subcategory,
    } as unknown as SubcategoryRepository,
  };
}

describe("scoring queue", () => {
  test("returns only in-scope participants with progress state", async () => {
    const deps = makeDeps({
      assignments: [assignment("cat", null)],
      registrations: [
        reg("r1", "101", "cat", null), // todo (no scores)
        reg("r2", "102", "cat", null), // draft (unfinished)
        reg("r3", "103", "cat", null), // finished
        reg("r4", "104", "other", null), // out of scope
      ],
      scores: [
        score("r2", "me", false),
        score("r3", "me", true),
        score("r3", "someone-else", false), // ignored (not mine)
      ],
    });

    const { events } = await getMyScoringQueueFn({ jurySubject: "me" }, deps);

    expect(events).toHaveLength(1);
    const p = events[0].participants;
    expect(p.map((x) => x.code).sort()).toEqual(["101", "102", "103"]);
    expect(p.find((x) => x.code === "101")?.state).toBe("todo");
    expect(p.find((x) => x.code === "102")?.state).toBe("draft");
    expect(p.find((x) => x.code === "103")?.state).toBe("finished");
    expect(p.find((x) => x.code === "101")?.finishedJurors).toBe(0);
    expect(p.find((x) => x.code === "103")?.finishedJurors).toBe(1);
    expect(p.find((x) => x.code === "103")?.maxExaminers).toBe(2);
    expect(events[0].eventName).toBe("Event 1");
    expect(events[0].currentPhaseId).toBe("phase-1");
    expect(events[0].currentPhaseName).toBe("Final phase");
  });

  test("a category assignment excludes a subcategory-only assignment's others", async () => {
    const deps = makeDeps({
      assignments: [assignment("cat", "sub")],
      registrations: [
        reg("r1", "201", "cat", "sub"), // matches
        reg("r2", "202", "cat", "other-sub"), // excluded (different sub)
        reg("r3", "203", "cat", null), // excluded (sub-scoped assignment)
      ],
      scores: [],
    });

    const { events } = await getMyScoringQueueFn({ jurySubject: "me" }, deps);
    expect(events[0].participants.map((x) => x.code)).toEqual(["201"]);
    expect(events[0].participants[0].subcategoryName).toBe("sub-sub");
  });

  test("marks a participant unavailable when the examiner limit is reached", async () => {
    const deps = makeDeps({
      assignments: [assignment("cat", null)],
      registrations: [reg("r1", "301", "cat", null)],
      scores: [score("r1", "jury-1", true), score("r1", "jury-2", true)],
    });

    const { events } = await getMyScoringQueueFn({ jurySubject: "me" }, deps);
    const participant = events[0].participants[0];

    expect(participant.finishedJurors).toBe(2);
    expect(participant.maxExaminers).toBe(2);
    expect(participant.capacityReached).toBe(true);
    expect(participant.state).toBe("todo");
  });

  test("returns only frozen qualifiers during a Top-N phase", async () => {
    const currentPhase = {
      id: "p2",
      name: "Final",
      order: 2,
      topNOnly: true,
    } as unknown as Phase;
    const lower = score("r1", "jury-1", true);
    const higher = {
      ...score("r2", "jury-1", true),
      value: 10,
    } as Score;
    const deps = makeDeps({
      assignments: [assignment("cat", null)],
      registrations: [
        reg("r1", "401", "cat", null),
        reg("r2", "402", "cat", null),
      ],
      scores: [lower, higher],
      currentPhase,
      topN: 1,
      maxExaminers: 1,
    });

    const { events } = await getMyScoringQueueFn({ jurySubject: "me" }, deps);

    expect(
      events[0].participants.map((participant) => participant.code),
    ).toEqual(["402"]);
  });

  test("no assignments -> empty queue", async () => {
    const deps = makeDeps({ assignments: [], registrations: [], scores: [] });
    const { events } = await getMyScoringQueueFn({ jurySubject: "me" }, deps);
    expect(events).toEqual([]);
  });

  test("excludes work that has not been turned in", async () => {
    const deps = makeDeps({
      assignments: [assignment("cat", null)],
      registrations: [
        reg("r1", "501", "cat", null),
        reg("r2", "502", "cat", null, null),
      ],
      scores: [],
    });

    const { events } = await getMyScoringQueueFn({ jurySubject: "me" }, deps);
    expect(
      events[0].participants.map((participant) => participant.code),
    ).toEqual(["501"]);
  });
});
