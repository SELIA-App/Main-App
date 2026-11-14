import { describe, expect, test } from "bun:test";
import {
  correctMyScoresFn,
  finishScoresFn,
  getScoringContextFn,
  getMyScoresFn,
  MaxExaminersReachedError,
  ScoreNotFinishableError,
  ScoresAlreadyFinishedError,
  ScoresNotFinishedError,
  ScoringPhaseLockedError,
  ScoreValidationError,
  ScoringAccessError,
  submitScoresFn,
  TopNScoringAccessError,
  WorkNotTurnedInError,
} from "../../src/app/scoring/juryScoringFns";
import { ScoringWindowClosedError } from "../../src/app/scoring/scoringWindow";
import { NotComingLockedError } from "../../src/app/accommodation/logisticsFns";
import { withMainParticipation } from "../support/participations";
import type {
  CategoryRepository,
  Criterion,
  CriterionRepository,
  EventScoringConfig,
  EventScoringConfigRepository,
  Event,
  EventRepository,
  JuryAssignment,
  JuryAssignmentRepository,
  Phase,
  PhaseRepository,
  Registration,
  RegistrationRepository,
  Score,
  ScoreRepository,
} from "../../src/core";

const REG: { id: string; eventId: string; categoryId: string; subcategoryId: string | null; turnedInAt: Date | null } = {
  id: "r1",
  eventId: "e1",
  categoryId: "cat",
  subcategoryId: null,
  turnedInAt: new Date("2026-01-01T00:00:00Z"),
};

const criteria = [
  {
    id: "c1",
    eventId: "e1",
    categoryId: "cat",
    subcategoryId: null,
    phaseId: "p1",
    name: "Idea",
    maxPoints: 10,
    isAutomatic: false,
    position: 0,
  },
  {
    id: "c2",
    eventId: "e1",
    categoryId: "cat",
    subcategoryId: null,
    phaseId: "p2",
    name: "Craft",
    maxPoints: 10,
    isAutomatic: false,
    position: 1,
  },
] as unknown as Criterion[];

const config = {
  pointStep: 0.5,
  maxExaminers: 2,
} as unknown as EventScoringConfig;

function makeDeps(opts: {
  assignments: Record<string, JuryAssignment[]>;
  /** Registrations marked „Няма да дойде“. */
  notComing?: string[];
  scores?: Score[];
  scoringConfig?: EventScoringConfig;
  currentPhase?: Phase | null;
  registrations?: (Registration | typeof REG)[];
  eventWindow?: { startsAt: Date | null; endsAt: Date | null };
  criteria?: Criterion[];
  /** Every phase of the event (default: p1 and the current one). */
  phases?: Phase[];
}) {
  const store: Score[] = [...(opts.scores ?? [])];
  const registrations = (opts.registrations ?? [REG]).map(
    (r) => withMainParticipation(r as never),
  );
  let seq = 0;
  const scoreRepository = {
    listByRegistration: async (rid: string) =>
      store.filter((s) => s.registrationId === rid),
    listByRegistrationIds: async (ids: string[]) =>
      store.filter((s) => ids.includes(s.registrationId)),
    findByKey: async (rid: string, cid: string, js: string) =>
      store.find(
        (s) =>
          s.registrationId === rid &&
          s.criterionId === cid &&
          s.jurySubject === js,
      ) ?? null,
    upsertScore: async (
      input: Omit<Score, "id" | "createdAt" | "updatedAt">,
    ) => {
      const existing = store.find(
        (s) =>
          s.registrationId === input.registrationId &&
          s.criterionId === input.criterionId &&
          s.jurySubject === input.jurySubject,
      );
      if (existing) {
        existing.value = input.value;
        existing.isFinished = input.isFinished;
        existing.source = input.source;
        return existing;
      }
      const row = {
        id: `s${++seq}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...input,
      } as Score;
      store.push(row);
      return row;
    },
  };
  const deps = {
    registrationRepository: {
      get: async (id: string) =>
        registrations.find((registration) => registration.id === id) ?? null,
      listByEvent: async () => registrations,
    } as unknown as RegistrationRepository,
    categoryRepository: {
      get: async () => null,
    } as unknown as CategoryRepository,
    criterionRepository: {
      listByEventCategory: async () => opts.criteria ?? criteria,
    } as unknown as CriterionRepository,
    eventScoringConfigRepository: {
      findScope: async () => opts.scoringConfig ?? config,
    } as unknown as EventScoringConfigRepository,
    juryAssignmentRepository: {
      listByJury: async (_e: string, js: string) => opts.assignments[js] ?? [],
    } as unknown as JuryAssignmentRepository,
    scoreRepository: scoreRepository as unknown as ScoreRepository,
    eventRepository: {
      get: async () =>
        ({
          currentPhaseId: opts.currentPhase?.id ?? null,
          startsAt: opts.eventWindow?.startsAt ?? new Date(Date.now() - 3_600_000),
          endsAt: opts.eventWindow?.endsAt ?? new Date(Date.now() + 3_600_000),
        }) as unknown as Event,
    } as unknown as EventRepository,
    phaseRepository: {
      get: async () => opts.currentPhase ?? null,
      listByEvent: async () =>
        opts.phases ??
        (opts.currentPhase
          ? ([
              { id: "p1", order: 1, topNOnly: false },
              opts.currentPhase,
            ] as unknown as Phase[])
          : []),
    } as unknown as PhaseRepository,
    participantLogisticsRepository: {
      findByRegistration: async (id: string) =>
        (opts.notComing ?? []).includes(id)
          ? ({ registrationId: id, willAttend: false } as never)
          : null,
    },
  };
  return { store, deps };
}

const assign = (
  jury: string,
  phaseId: string | null = null,
): Record<string, JuryAssignment[]> => ({
  [jury]: [
    {
      categoryId: "cat",
      subcategoryId: null,
      phaseId,
    } as unknown as JuryAssignment,
  ],
});

const finishedScore = (jury: string, criterionId: string): Score =>
  ({
    id: `${jury}-${criterionId}`,
    registrationId: "r1",
    criterionId,
    jurySubject: jury,
    value: 8,
    isFinished: true,
    source: "jury",
  }) as unknown as Score;

describe("jury scoring", () => {
  test("rejects scoring work that has not been turned in", async () => {
    const { deps } = makeDeps({
      assignments: assign("j1"),
      registrations: [{ ...REG, turnedInAt: null }],
    });

    await expect(
      getScoringContextFn({ registrationId: REG.id, jurySubject: "j1" }, deps),
    ).rejects.toBeInstanceOf(WorkNotTurnedInError);
  });

  test("rejects a participant outside the frozen Top-N qualification set", async () => {
    const otherRegistration = {
      ...REG,
      id: "r2",
    } as unknown as Registration;
    const currentPhase = {
      id: "p2",
      order: 2,
      topNOnly: true,
    } as unknown as Phase;
    const { deps } = makeDeps({
      assignments: assign("j1"),
      registrations: [REG, otherRegistration],
      currentPhase,
      scoringConfig: {
        ...config,
        topN: 1,
        maxExaminers: 1,
      } as EventScoringConfig,
      scores: [
        finishedScore("j0", "c1"),
        {
          ...finishedScore("j0", "c1"),
          id: "r2-c1-j0",
          registrationId: "r2",
          value: 10,
        },
      ],
    });

    await expect(
      getScoringContextFn({ registrationId: REG.id, jurySubject: "j1" }, deps),
    ).rejects.toBeInstanceOf(TopNScoringAccessError);
  });

  test("a null phase assignment exposes criteria from every phase", async () => {
    const { deps } = makeDeps({ assignments: assign("j1") });
    const context = await getScoringContextFn(
      { registrationId: "r1", jurySubject: "j1" },
      deps,
    );

    expect(context.criteria.map((criterion) => criterion.id)).toEqual([
      "c1",
      "c2",
    ]);
  });

  test("a phase assignment exposes only criteria from that phase", async () => {
    const { deps } = makeDeps({ assignments: assign("j1", "p1") });
    const context = await getScoringContextFn(
      { registrationId: "r1", jurySubject: "j1" },
      deps,
    );

    expect(context.criteria.map((criterion) => criterion.id)).toEqual(["c1"]);
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c2", value: 5 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoreValidationError);
  });

  test("rejects a jury member not assigned to the scope", async () => {
    const { deps } = makeDeps({ assignments: assign("j1") });
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j2",
          items: [{ criterionId: "c1", value: 5 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoringAccessError);
  });

  test("rejects a value above the criterion max", async () => {
    const { deps } = makeDeps({ assignments: assign("j1") });
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c1", value: 20 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoreValidationError);
  });

  test("takes one decimal whatever the point step, but not two", async () => {
    const { deps } = makeDeps({ assignments: assign("j1") });
    await submitScoresFn(
      {
        registrationId: "r1",
        jurySubject: "j1",
        items: [{ criterionId: "c1", value: 0.3 }],
      },
      deps,
    );
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c1", value: 0.25 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoreValidationError);
  });

  test("rejects a criterion that does not apply", async () => {
    const { deps } = makeDeps({ assignments: assign("j1") });
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "nope", value: 5 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoreValidationError);
  });

  test("saves valid scores as drafts (not finished)", async () => {
    const { store, deps } = makeDeps({ assignments: assign("j1") });
    const saved = await submitScoresFn(
      {
        registrationId: "r1",
        jurySubject: "j1",
        items: [
          { criterionId: "c1", value: 7.5 },
          { criterionId: "c2", value: 6 },
        ],
      },
      deps,
    );
    expect(saved.scores).toHaveLength(2);
    expect(saved.changed).toBe(true);
    expect(store.every((s) => !s.isFinished)).toBe(true);
    expect(store.find((s) => s.criterionId === "c1")?.value).toBe(7.5);
  });

  test("reports no change when the values are already stored", async () => {
    const { deps } = makeDeps({ assignments: assign("j1") });
    const payload = {
      registrationId: "r1",
      jurySubject: "j1",
      items: [{ criterionId: "c1", value: 7.5 }],
    };
    await submitScoresFn(payload, deps);
    const again = await submitScoresFn(payload, deps);
    expect(again.changed).toBe(false);
    expect(again.scores[0].value).toBe(7.5);
  });

  test("rejects saving once the jury member has finished", async () => {
    const { deps } = makeDeps({
      assignments: assign("j1"),
      scores: [finishedScore("j1", "c1"), finishedScore("j1", "c2")],
    });
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c1", value: 1 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoresAlreadyFinishedError);
  });

  test("rejects saving and finishing outside the event's run", async () => {
    const ended = makeDeps({
      assignments: assign("j1"),
      eventWindow: {
        startsAt: new Date("2020-01-01T08:00:00Z"),
        endsAt: new Date("2020-01-01T18:00:00Z"),
      },
    });
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c1", value: 5 }],
        },
        ended.deps,
      ),
    ).rejects.toBeInstanceOf(ScoringWindowClosedError);
    await expect(
      finishScoresFn({ registrationId: "r1", jurySubject: "j1" }, ended.deps),
    ).rejects.toBeInstanceOf(ScoringWindowClosedError);
  });

  test("someone marked „Няма да дойде“ can be read but not scored, finished or corrected", async () => {
    const { store, deps } = makeDeps({
      assignments: assign("j1"),
      notComing: ["r1"],
      scores: [{ ...finishedScore("j1", "c1"), isFinished: false }],
    });
    const before = structuredClone(store);
    await expect(
      submitScoresFn(
        { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "c2", value: 5 }] },
        deps,
      ),
    ).rejects.toBeInstanceOf(NotComingLockedError);
    await expect(
      finishScoresFn({ registrationId: "r1", jurySubject: "j1" }, deps),
    ).rejects.toBeInstanceOf(NotComingLockedError);
    await expect(
      correctMyScoresFn(
        { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "c1", value: 5 }] },
        deps,
      ),
    ).rejects.toBeInstanceOf(NotComingLockedError);
    expect(store).toEqual(before);
    expect(
      await getMyScoresFn({ registrationId: "r1", jurySubject: "j1" }, deps),
    ).toHaveLength(1);
  });

  test("cannot finish until every criterion is scored", async () => {
    const { deps } = makeDeps({ assignments: assign("j1") });
    await submitScoresFn(
      {
        registrationId: "r1",
        jurySubject: "j1",
        items: [{ criterionId: "c1", value: 8 }],
      },
      deps,
    );
    await expect(
      finishScoresFn({ registrationId: "r1", jurySubject: "j1" }, deps),
    ).rejects.toBeInstanceOf(ScoreNotFinishableError);
  });

  test("finishing marks all of the jury's scores finished", async () => {
    const { store, deps } = makeDeps({ assignments: assign("j1") });
    await submitScoresFn(
      {
        registrationId: "r1",
        jurySubject: "j1",
        items: [
          { criterionId: "c1", value: 8 },
          { criterionId: "c2", value: 9 },
        ],
      },
      deps,
    );
    const finished = await finishScoresFn(
      { registrationId: "r1", jurySubject: "j1" },
      deps,
    );
    expect(finished).toHaveLength(2);
    expect(store.every((s) => s.isFinished)).toBe(true);
  });

  test("blocks finishing once maxExaminers jury are done", async () => {
    const { deps } = makeDeps({
      assignments: { ...assign("j3"), j1: [], j2: [] },
      scores: [
        finishedScore("j1", "c1"),
        finishedScore("j1", "c2"),
        finishedScore("j2", "c1"),
        finishedScore("j2", "c2"),
        // j3 has drafts for both criteria
        { ...finishedScore("j3", "c1"), isFinished: false } as Score,
        { ...finishedScore("j3", "c2"), isFinished: false } as Score,
      ],
    });
    await expect(
      finishScoresFn({ registrationId: "r1", jurySubject: "j3" }, deps),
    ).rejects.toBeInstanceOf(MaxExaminersReachedError);
  });

  test("getMyScores returns only the caller's scores in the assigned phase", async () => {
    const { deps } = makeDeps({
      assignments: assign("j1", "p1"),
      scores: [
        finishedScore("j1", "c1"),
        finishedScore("j1", "c2"),
        finishedScore("j2", "c1"),
      ],
    });
    const mine = await getMyScoresFn(
      { registrationId: "r1", jurySubject: "j1" },
      deps,
    );
    expect(mine).toHaveLength(1);
    expect(mine[0].jurySubject).toBe("j1");
  });
  describe("a juror of one phase and a criterion of no phase", () => {
    // c1 belongs to p1; „any“ to no phase. The juror is assigned to p1 only.
    const withAny = [
      criteria[0]!,
      { ...criteria[1]!, id: "any", name: "Any", phaseId: null },
    ] as Criterion[];
    const p0 = { id: "p0", name: "Подготовка", order: 0, topNOnly: false } as unknown as Phase;
    const p1 = { id: "p1", name: "Първи кръг", order: 1, topNOnly: false } as unknown as Phase;
    const p2 = { id: "p2", name: "Финал", order: 2, topNOnly: false } as unknown as Phase;
    const setup = (currentPhase: Phase) =>
      makeDeps({
        assignments: assign("j1", "p1"),
        currentPhase,
        criteria: withAny,
        phases: [p0, p1, p2],
      }).deps;

    test("in their phase they score it beside their phase's criteria", async () => {
      const context = await getScoringContextFn(
        { registrationId: "r1", jurySubject: "j1" },
        setup(p1),
      );
      expect(context.criteria.map((c) => c.id)).toEqual(["c1", "any"]);
      expect(context.lockedCriteria).toEqual([]);
      await submitScoresFn(
        { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "any", value: 6 }] },
        setup(p1),
      );
    });

    test("before their phase it is still to come, named after their phase", async () => {
      const context = await getScoringContextFn(
        { registrationId: "r1", jurySubject: "j1" },
        setup(p0),
      );
      expect(context.criteria).toEqual([]);
      expect(
        context.lockedCriteria.map((c) => [c.id, c.phaseName, c.upcoming]),
      ).toEqual([
        ["c1", "Първи кръг", true],
        ["any", "Първи кръг", true],
      ]);
      await expect(
        submitScoresFn(
          { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "any", value: 6 }] },
          setup(p0),
        ),
      ).rejects.toBeInstanceOf(ScoringPhaseLockedError);
    });

    test("after their phase it is over", async () => {
      const context = await getScoringContextFn(
        { registrationId: "r1", jurySubject: "j1" },
        setup(p2),
      );
      expect(context.criteria).toEqual([]);
      expect(context.lockedCriteria.map((c) => [c.id, c.upcoming])).toEqual([
        ["c1", false],
        ["any", false],
      ]);
    });
  });

  test("a later phase's criteria are locked as upcoming, not as over", async () => {
    const { deps } = makeDeps({
      assignments: assign("j1"),
      currentPhase: { id: "p0", name: "Подготовка", order: 0, topNOnly: false } as unknown as Phase,
    });
    const context = await getScoringContextFn(
      { registrationId: "r1", jurySubject: "j1" },
      deps,
    );
    // c1 is of p1, after the current p0.
    expect(context.lockedCriteria.find((c) => c.id === "c1")?.upcoming).toBe(true);
  });

  test("in the current phase, other phases' criteria are locked and shown read-only", async () => {
    const { deps } = makeDeps({
      assignments: assign("j1"),
      currentPhase: { id: "p2", name: "Тест", order: 2, topNOnly: false } as unknown as Phase,
      scores: [finishedScore("j1", "c1")],
    });
    const context = await getScoringContextFn(
      { registrationId: "r1", jurySubject: "j1" },
      deps,
    );

    expect(context.criteria.map((c) => c.id)).toEqual(["c2"]);
    expect(context.lockedCriteria).toEqual([
      { id: "c1", name: "Idea", maxPoints: 10, phaseName: "", upcoming: false, value: 8 },
    ]);
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c1", value: 5 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoringPhaseLockedError);
  });

  test("a jury member corrects their own finished scores, which stay finished", async () => {
    const { deps, store } = makeDeps({
      assignments: assign("j1"),
      scores: [finishedScore("j1", "c1"), finishedScore("j1", "c2")],
    });
    const { changed } = await correctMyScoresFn(
      {
        registrationId: "r1",
        jurySubject: "j1",
        items: [{ criterionId: "c1", value: 9.5 }],
      },
      deps,
    );

    expect(changed).toBe(true);
    expect(store.find((s) => s.criterionId === "c1")).toMatchObject({
      value: 9.5,
      isFinished: true,
    });
  });

  test("correcting needs finished scores, the event's run and an open phase", async () => {
    const correct = (deps: Parameters<typeof correctMyScoresFn>[1]) =>
      correctMyScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c1", value: 5 }],
        },
        deps,
      );
    const draft = makeDeps({
      assignments: assign("j1"),
      scores: [{ ...finishedScore("j1", "c1"), isFinished: false }],
    });
    await expect(correct(draft.deps)).rejects.toBeInstanceOf(
      ScoresNotFinishedError,
    );

    const ended = makeDeps({
      assignments: assign("j1"),
      scores: [finishedScore("j1", "c1"), finishedScore("j1", "c2")],
      eventWindow: { startsAt: new Date(0), endsAt: new Date(1) },
    });
    await expect(correct(ended.deps)).rejects.toBeInstanceOf(
      ScoringWindowClosedError,
    );

    const nextPhase = makeDeps({
      assignments: assign("j1"),
      currentPhase: { id: "p2", order: 2, topNOnly: false } as unknown as Phase,
      scores: [finishedScore("j1", "c1"), finishedScore("j1", "c2")],
    });
    await expect(correct(nextPhase.deps)).rejects.toBeInstanceOf(
      ScoringPhaseLockedError,
    );
  });
});
