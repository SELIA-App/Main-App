import { fakeCategoryLabelRepository, labelRow } from "../support/category-labels";
import { describe, expect, test } from "bun:test";
import {
  correctJurorScoresFn,
  getScoringBoardChangesFn,
  getScoringBoardFn,
  getScoringOverviewFn,
} from "../../src/app/scoring/scoringBoardFns";
import {
  ScoreValidationError,
  ScoringAccessError,
} from "../../src/app/scoring/juryScoringFns";
import { NotComingLockedError } from "../../src/app/accommodation/logisticsFns";
import { createInMemoryScoringActivityLog } from "../../src/infrastructure/cache/scoring-activity-log";
import {
  fakeParticipationRepository,
  withMainParticipation,
} from "../support/participations";
import type {
  Category,
  CategoryLabel,
  Criterion,
  Event,
  JuryAssignment,
  Registration,
  Score,
} from "../../src/core";

const NOW = new Date("2026-11-14T10:00:00Z");
const HOUR = 3_600_000;

const event = (id: string, startOffsetH: number, endOffsetH: number) =>
  ({
    id,
    name: `Event ${id}`,
    shortName: id.toUpperCase(),
    startsAt: new Date(NOW.getTime() + startOffsetH * HOUR),
    endsAt: new Date(NOW.getTime() + endOffsetH * HOUR),
    currentPhaseId: null,
  }) as unknown as Event;

const criterion = (
  id: string,
  extra: Partial<Criterion> = {},
): Criterion =>
  ({
    id,
    eventId: "e1",
    categoryId: "cat",
    subcategoryId: null,
    phaseId: null,
    name: id.toUpperCase(),
    maxPoints: 10,
    isAutomatic: false,
    position: 0,
    ...extra,
  }) as unknown as Criterion;

const registration = (
  id: string,
  extra: {
    turnedInAt?: Date | null;
    subcategoryId?: string | null;
    categoryId?: string;
    categoryLabelId?: string | null;
    status?: Registration["status"];
  } = {},
): Registration =>
  withMainParticipation({
    id,
    eventId: "e1",
    code: id.replace("r", "10"),
    logtoSubject: `user-${id}`,
    status: "confirmed",
    categoryId: "cat",
    subcategoryId: null,
    turnedInAt: new Date("2026-11-14T08:00:00Z"),
    ...extra,
  }) as unknown as Registration;

const assignment = (
  jurySubject: string,
  extra: Partial<JuryAssignment> = {},
): JuryAssignment =>
  ({
    id: `a-${jurySubject}`,
    eventId: "e1",
    categoryId: "cat",
    subcategoryId: null,
    phaseId: null,
    jurySubject,
    ...extra,
  }) as unknown as JuryAssignment;

const score = (
  jurySubject: string,
  registrationId: string,
  criterionId: string,
  value: number,
  isFinished = true,
): Score =>
  ({
    id: `${jurySubject}-${registrationId}-${criterionId}`,
    registrationId,
    criterionId,
    jurySubject,
    value,
    isFinished,
    source: "jury",
  }) as unknown as Score;

function makeDeps(opts: {
  events?: Event[];
  criteria?: Criterion[];
  registrations?: Registration[];
  assignments?: JuryAssignment[];
  scores?: Score[];
  categories?: Category[];
  /** Registrations the Registry recorded as arrived. */
  arrived?: string[];
  /** Registrations marked „Няма да дойде“. */
  notComing?: string[];
  labels?: CategoryLabel[];
  /** Age groups per category id. */
  subcategories?: Record<string, string[]>;
  phases?: { id: string; name: string; order: number }[];
}) {
  const events = opts.events ?? [event("e1", -1, 8)];
  const registrations = opts.registrations ?? [];
  const assignments = opts.assignments ?? [];
  const store = [...(opts.scores ?? [])];
  const categories =
    opts.categories ?? ([{ id: "cat", name: "Math", eventId: "e1" }] as Category[]);
  const deps = {
    eventRepository: {
      get: async (id: string) => events.find((e) => e.id === id) ?? null,
      getAll: async () => events,
    },
    phaseRepository: {
      get: async (id: string) => opts.phases?.find((p) => p.id === id) ?? null,
      listByEvent: async () => opts.phases ?? [],
    },
    categoryRepository: {
      get: async (id: string) => categories.find((c) => c.id === id) ?? null,
      listByEvent: async (eventId: string) =>
        categories.filter((c) => c.eventId === eventId),
    },
    subcategoryRepository: {
      get: async (id: string) => ({ id, name: `Sub ${id}`, categoryId: "cat" }),
      listByCategory: async (categoryId: string) =>
        (opts.subcategories?.[categoryId] ?? []).map((id) => ({
          id,
          name: `Sub ${id}`,
          categoryId,
        })),
    },
    criterionRepository: {
      listByEventCategory: async (_e: string, categoryId: string) =>
        (opts.criteria ?? [criterion("c1"), criterion("c2")]).filter(
          (c) => c.categoryId === categoryId,
        ),
    },
    eventScoringConfigRepository: {
      findScope: async () => ({ pointStep: 0.5, maxExaminers: 2, topN: null }),
    },
    juryAssignmentRepository: {
      listBySubject: async (subject: string) =>
        assignments.filter((a) => a.jurySubject === subject),
      listByJury: async (eventId: string, subject: string) =>
        assignments.filter(
          (a) => a.eventId === eventId && a.jurySubject === subject,
        ),
      listByEvent: async (eventId: string) =>
        assignments.filter((a) => a.eventId === eventId),
    },
    registrationRepository: {
      get: async (id: string) => registrations.find((r) => r.id === id) ?? null,
      listByEvent: async (eventId: string) =>
        registrations.filter((r) => r.eventId === eventId),
    },
    categoryLabelRepository: fakeCategoryLabelRepository(opts.labels ?? []),
    participationRepository: fakeParticipationRepository(
      () => registrations as never,
    ),
    scoreRepository: {
      listByRegistration: async (id: string) =>
        store.filter((s) => s.registrationId === id),
      listByRegistrationIds: async (ids: string[]) =>
        store.filter((s) => ids.includes(s.registrationId)),
      upsertScore: async (input: Omit<Score, "id" | "createdAt" | "updatedAt">) => {
        const existing = store.find(
          (s) =>
            s.registrationId === input.registrationId &&
            s.criterionId === input.criterionId &&
            s.jurySubject === input.jurySubject,
        );
        if (existing) return Object.assign(existing, input);
        const row = { id: `new-${store.length}`, ...input } as Score;
        store.push(row);
        return row;
      },
    },
    participantLogisticsRepository: {
      listByEvent: async () => [
        ...(opts.arrived ?? []).map((registrationId) => ({
          registrationId,
          arrivedAt: NOW,
          willAttend: true,
        })),
        ...(opts.notComing ?? []).map((registrationId) => ({
          registrationId,
          arrivedAt: null,
          willAttend: false,
        })),
      ],
      findByRegistration: async (registrationId: string) =>
        (opts.notComing ?? []).includes(registrationId)
          ? { registrationId, arrivedAt: null, willAttend: false }
          : null,
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async (subject: string) => ({
        givenName: `Name of ${subject}`,
        // Participants have all three names; staff are looked up by given name only.
        ...(subject.startsWith("user-")
          ? { middleName: "Петров", familyName: "Иванов" }
          : {}),
      }),
    },
  };
  return { deps: deps as never, store, registrations };
}

const juror = { subject: "j1", isAdmin: false, now: NOW };
const admin = { subject: "boss", isAdmin: true, seesAll: true, now: NOW };
const coordinator = { subject: "co", isAdmin: false, seesAll: true, now: NOW };

describe("getScoringOverviewFn", () => {
  const selected = { eventId: "e1" };

  const tab = (subcategoryId: string | null, categoryId = "cat", categoryName = "Math") => ({
    categoryId,
    categoryName,
    subcategoryId,
    subcategoryName: subcategoryId ? `Sub ${subcategoryId}` : null,
  });

  test("a juror gets their assignments as tabs while the event runs", async () => {
    const { deps } = makeDeps({
      assignments: [
        assignment("j1"),
        assignment("j1", { id: "a2", phaseId: "p2" }),
        assignment("j1", { id: "a3", subcategoryId: "s5" }),
      ],
    });
    const overview = await getScoringOverviewFn(selected, juror, deps);
    expect(overview.window).toBe("active");
    expect(overview.event.shortName).toBe("E1");
    // The whole category already covers its age group: one tab.
    expect(overview.scopes).toEqual([tab(null)]);
  });

  test("a category with age groups is a tab per age group", async () => {
    const subcategories = { cat: ["s5", "s8", "s11"] };
    const whole = makeDeps({ assignments: [assignment("j1")], subcategories });
    expect((await getScoringOverviewFn(selected, juror, whole.deps)).scopes).toEqual([
      tab("s5"),
      tab("s8"),
      tab("s11"),
    ]);
    const some = makeDeps({
      assignments: [
        assignment("j1", { subcategoryId: "s11" }),
        assignment("j1", { id: "a2", subcategoryId: "s5" }),
      ],
      subcategories,
    });
    // Only the assigned ones, in the age groups' own order.
    expect((await getScoringOverviewFn(selected, juror, some.deps)).scopes).toEqual([
      tab("s5"),
      tab("s11"),
    ]);
    const all = makeDeps({ subcategories });
    expect((await getScoringOverviewFn(selected, admin, all.deps)).scopes).toEqual([
      tab("s5"),
      tab("s8"),
      tab("s11"),
    ]);
  });

  test("a group category stays one tab", async () => {
    const { deps } = makeDeps({
      categories: [{ id: "cat", name: "Math", eventId: "e1", isGroup: true }] as Category[],
      assignments: [assignment("j1")],
      subcategories: { cat: ["s5", "s8"] },
    });
    for (const viewer of [admin, juror]) {
      expect((await getScoringOverviewFn(selected, viewer, deps)).scopes).toEqual([tab(null)]);
    }
  });

  test("a juror may open an assigned event outside its run, with the window", async () => {
    const { deps } = makeDeps({
      events: [event("e1", 20, 30)],
      assignments: [assignment("j1")],
    });
    const overview = await getScoringOverviewFn(selected, juror, deps);
    expect(overview.window).toBe("not_started");
    expect(overview.event.id).toBe("e1");
    expect(overview.scopes).toHaveLength(1);
  });

  test("a juror cannot open an event they are not assigned to", async () => {
    const { deps } = makeDeps({
      events: [event("e1", -1, 8), event("e2", -1, 8)],
      assignments: [assignment("j1", { eventId: "e2" })],
    });
    await expect(
      getScoringOverviewFn(selected, juror, deps),
    ).rejects.toBeInstanceOf(ScoringAccessError);
    await expect(
      getScoringOverviewFn({ eventId: "nope" }, juror, deps),
    ).rejects.toBeInstanceOf(ScoringAccessError);
  });

  test("an admin or coordinator sees every category with criteria, even after the end", async () => {
    const { deps } = makeDeps({
      events: [event("e1", -30, -20)],
      categories: [
        { id: "cat", name: "Math", eventId: "e1" },
        { id: "empty", name: "No criteria", eventId: "e1" },
      ] as Category[],
    });
    for (const viewer of [admin, coordinator]) {
      const overview = await getScoringOverviewFn(selected, viewer, deps);
      expect(overview.window).toBe("ended");
      expect(overview.scopes.map((s) => s.categoryId)).toEqual(["cat"]);
    }
  });
});

describe("getScoringBoardFn", () => {
  const scope = { eventId: "e1", categoryId: "cat", subcategoryId: null };

  test("a juror sees everyone in the category with their own scores", async () => {
    const { deps } = makeDeps({
      registrations: [
        registration("r1"),
        registration("r2", { turnedInAt: null }),
        registration("r3", { status: "cancelled_by_admin" }),
      ],
      assignments: [assignment("j1"), assignment("j2")],
      scores: [
        score("j1", "r1", "c1", 7),
        score("j1", "r1", "c2", 5, false),
        score("j2", "r1", "c1", 9),
        score("j2", "r1", "c2", 9),
      ],
    });
    const board = await getScoringBoardFn(scope, juror, deps);

    expect(board.canScore).toBe(true);
    expect(board.criteria.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(board.participants.map((p) => p.registrationId)).toEqual([
      "r1",
      "r2",
    ]);
    const [r1, r2] = board.participants;
    expect(r1.name).toBe("Name of user-r1 П. Иванов");
    expect(r1.myScores).toEqual({ c1: 7, c2: 5 });
    expect(r1.myState).toBe("draft");
    expect(r1.myTotal).toBe(12);
    expect(r1.juryTotal).toBe(18);
    expect(r1.finishedJurors).toBe(1);
    expect(r1.criteriaAverages).toBeNull();
    expect(r1.jurors).toBeNull();
    expect(r2.turnedIn).toBe(false);
    expect(r2.myState).toBe("todo");
  });

  test("a juror assigned to one subcategory sees only that subcategory", async () => {
    const { deps } = makeDeps({
      registrations: [
        registration("r1", { subcategoryId: "s5" }),
        registration("r2", { subcategoryId: "s6" }),
      ],
      assignments: [assignment("j1", { subcategoryId: "s5" })],
    });
    const board = await getScoringBoardFn(
      { ...scope, subcategoryId: "s5" },
      juror,
      deps,
    );
    expect(board.participants.map((p) => p.registrationId)).toEqual(["r1"]);
    expect(board.participants[0].subcategoryName).toBe("Sub s5");
    await expect(getScoringBoardFn(scope, juror, deps)).rejects.toBeInstanceOf(
      ScoringAccessError,
    );
  });

  test("with no participants yet, the criteria are still the columns", async () => {
    const { deps } = makeDeps({
      criteria: [criterion("c1"), criterion("c2")],
      registrations: [],
      assignments: [assignment("j1")],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.participants).toEqual([]);
    expect(board.criteria.map((c) => c.id)).toEqual(["c1", "c2"]);
  });

  test("a juror only sees the criteria of the phases they are assigned to", async () => {
    const { deps } = makeDeps({
      criteria: [criterion("c1", { phaseId: "p1" }), criterion("c2", { phaseId: "p2" })],
      registrations: [registration("r1")],
      assignments: [assignment("j1", { phaseId: "p2" })],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.criteria.map((c) => c.id)).toEqual(["c2"]);
  });

  test("in the current phase, a juror's state counts only that phase's criteria", async () => {
    const { deps } = makeDeps({
      events: [{ ...event("e1", -1, 8), currentPhaseId: "p2" } as Event],
      criteria: [criterion("c1", { phaseId: "p1" }), criterion("c2", { phaseId: "p2" })],
      registrations: [registration("r1")],
      assignments: [assignment("j1")],
      scores: [score("j1", "r1", "c1", 7)],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.lockedCriterionIds).toEqual(["c1"]);
    const [r1] = board.participants;
    expect(r1.myScores).toEqual({ c1: 7 });
    expect(r1.myState).toBe("todo");
  });

  describe("a juror of one phase and a criterion of no phase", () => {
    const PHASES = [
      { id: "p1", name: "Първи кръг", order: 1 },
      { id: "p2", name: "Финал", order: 2 },
    ];
    const setup = (currentPhaseId: string) =>
      makeDeps({
        events: [{ ...event("e1", -1, 8), currentPhaseId } as Event],
        phases: PHASES,
        criteria: [criterion("c1", { phaseId: "p1" }), criterion("any", { phaseId: null })],
        registrations: [registration("r1")],
        assignments: [assignment("j1", { phaseId: "p2" })],
      }).deps;

    test("before their phase: the criterion is theirs, still to come", async () => {
      const board = await getScoringBoardFn(scope, juror, setup("p1"));
      expect(board.criteria.map((c) => c.id)).toEqual(["any"]);
      expect(board.lockedCriteria).toEqual([
        { id: "any", phaseName: "Финал", upcoming: true },
      ]);
      expect(board.participants[0]!.criterionIds).toEqual(["any"]);
    });

    test("in their phase: it is open", async () => {
      const board = await getScoringBoardFn(scope, juror, setup("p2"));
      expect(board.criteria.map((c) => c.id)).toEqual(["any"]);
      expect(board.lockedCriterionIds).toEqual([]);
    });
  });

  test("a past phase's criteria are locked as over, with the phase named", async () => {
    const { deps } = makeDeps({
      events: [{ ...event("e1", -1, 8), currentPhaseId: "p2" } as Event],
      phases: [
        { id: "p1", name: "Първи кръг", order: 1 },
        { id: "p2", name: "Финал", order: 2 },
      ],
      criteria: [criterion("c1", { phaseId: "p1" }), criterion("c2", { phaseId: "p2" })],
      registrations: [registration("r1")],
      assignments: [assignment("j1")],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.lockedCriteria).toEqual([
      { id: "c1", phaseName: "Първи кръг", upcoming: false },
    ]);
  });

  test("each participant carries the name of their label in this category", async () => {
    const { deps } = makeDeps({
      registrations: [
        registration("r1", { categoryLabelId: "l-design" }),
        registration("r2", { categoryLabelId: "l-concept" }),
        registration("r3"),
      ],
      assignments: [assignment("j1")],
      labels: [
        labelRow("cat", "Дизайн", { id: "l-design" }),
        labelRow("cat", "Концепция", { id: "l-concept" }),
      ],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.participants.map((p) => [p.registrationId, p.categoryLabelName])).toEqual([
      ["r1", "Дизайн"],
      ["r2", "Концепция"],
      ["r3", null],
    ]);
  });

  test("each participant carries whether the Registry recorded the arrival", async () => {
    const { deps } = makeDeps({
      registrations: [registration("r1"), registration("r2")],
      assignments: [assignment("j1")],
      arrived: ["r2"],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.participants.map((p) => [p.registrationId, p.attended])).toEqual([
      ["r1", false],
      ["r2", true],
    ]);
  });

  test("each participant carries whether they are marked „Няма да дойде“", async () => {
    const { deps } = makeDeps({
      registrations: [registration("r1"), registration("r2"), registration("r3")],
      assignments: [assignment("j1")],
      arrived: ["r2"],
      notComing: ["r3"],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.participants.map((p) => [p.registrationId, p.willAttend])).toEqual([
      ["r1", true],
      ["r2", true],
      ["r3", false],
    ]);
  });

  test("a juror opens the board outside the event's run but cannot score", async () => {
    const { deps } = makeDeps({
      events: [event("e1", -30, -20)],
      registrations: [registration("r1")],
      assignments: [assignment("j1")],
      scores: [score("j1", "r1", "c1", 7)],
    });
    const board = await getScoringBoardFn(scope, juror, deps);
    expect(board.window).toBe("ended");
    expect(board.canScore).toBe(false);
    expect(board.participants[0].myScores).toEqual({ c1: 7 });
  });

  test("a coordinator sees every juror's scores but never scores", async () => {
    const { deps } = makeDeps({
      registrations: [registration("r1")],
      assignments: [assignment("j1")],
      scores: [score("j1", "r1", "c1", 6), score("j1", "r1", "c2", 8)],
    });
    const board = await getScoringBoardFn(scope, coordinator, deps);
    expect(board.isAdmin).toBe(false);
    expect(board.seesAll).toBe(true);
    expect(board.canScore).toBe(false);
    expect(board.participants[0].myScores).toBeNull();
    expect(board.participants[0].criteriaAverages).toEqual({ c1: 6, c2: 8 });
    expect(board.participants[0].jurors).toHaveLength(1);
  });

  test("an organizer sees averages and every assigned juror, any time", async () => {
    const { deps } = makeDeps({
      events: [event("e1", -30, -20)],
      registrations: [registration("r1")],
      assignments: [assignment("j1"), assignment("j2"), assignment("j3")],
      scores: [
        score("j1", "r1", "c1", 6),
        score("j1", "r1", "c2", 8),
        score("j2", "r1", "c1", 8),
        score("j2", "r1", "c2", 4),
        score("j3", "r1", "c1", 1, false),
      ],
    });
    const board = await getScoringBoardFn(scope, admin, deps);
    const [r1] = board.participants;
    expect(board.canScore).toBe(false);
    expect(r1.myScores).toBeNull();
    expect(r1.criteriaAverages).toEqual({ c1: 7, c2: 6 });
    expect(r1.total).toBe(13);
    expect(r1.jurors).toEqual([
      { subject: "j1", name: "Name of j1", state: "finished", scores: { c1: 6, c2: 8 }, total: 14 },
      { subject: "j2", name: "Name of j2", state: "finished", scores: { c1: 8, c2: 4 }, total: 12 },
      { subject: "j3", name: "Name of j3", state: "draft", scores: { c1: 1 }, total: 1 },
    ]);
  });
});

describe("getScoringBoardFn without the juror's permission", () => {
  test("an admin with an assignment but no juror's permission only watches", async () => {
    const { deps } = makeDeps({
      registrations: [registration("r1")],
      assignments: [assignment("boss")],
    });
    const board = await getScoringBoardFn(
      { eventId: "e1", categoryId: "cat", subcategoryId: null },
      { ...admin, isJuror: false },
      deps,
    );
    expect(board.canScore).toBe(false);
    expect(board.participants[0]!.myState).toBeNull();
    expect(board.jurorRoleMissing).toBe(true);
  });
});

describe("correctJurorScoresFn", () => {
  test("changes a juror's existing value and keeps it finished", async () => {
    const { deps, store } = makeDeps({
      registrations: [registration("r1")],
      scores: [score("j1", "r1", "c1", 6), score("j1", "r1", "c2", 8)],
    });
    const result = await correctJurorScoresFn(
      {
        registrationId: "r1",
        jurySubject: "j1",
        items: [
          { criterionId: "c1", value: 6 },
          { criterionId: "c2", value: 9.5 },
        ],
      },
      deps,
    );
    expect(result.changed).toBe(true);
    const c2 = store.find((s) => s.criterionId === "c2")!;
    expect(c2.value).toBe(9.5);
    expect(c2.isFinished).toBe(true);
  });

  test("reports no change when nothing differs", async () => {
    const { deps } = makeDeps({
      registrations: [registration("r1")],
      scores: [score("j1", "r1", "c1", 6)],
    });
    const result = await correctJurorScoresFn(
      {
        registrationId: "r1",
        jurySubject: "j1",
        items: [{ criterionId: "c1", value: 6 }],
      },
      deps,
    );
    expect(result.changed).toBe(false);
  });

  test("refuses someone marked „Няма да дойде“", async () => {
    const { deps, store } = makeDeps({
      registrations: [registration("r1")],
      scores: [score("j1", "r1", "c1", 6)],
      notComing: ["r1"],
    });
    await expect(
      correctJurorScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c1", value: 7 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(NotComingLockedError);
    expect(store[0].value).toBe(6);
  });

  test("never scores on a juror's behalf", async () => {
    const { deps } = makeDeps({
      registrations: [registration("r1")],
      scores: [score("j1", "r1", "c1", 6)],
    });
    await expect(
      correctJurorScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [{ criterionId: "c2", value: 3 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoreValidationError);
  });
});

describe("getScoringBoardChangesFn", () => {
  const scope = { eventId: "e1", categoryId: "cat", subcategoryId: null };
  const OLD = new Date("2026-11-14T09:00:00Z");
  const RECENT = new Date("2026-11-14T09:59:55Z");
  const SINCE = new Date("2026-11-14T09:59:58Z");
  const stamped = <T extends object>(row: T, updatedAt: Date) =>
    ({ ...row, updatedAt }) as T;

  const setup = () => {
    const log = createInMemoryScoringActivityLog(() => RECENT.getTime());
    const { deps } = makeDeps({
      registrations: [
        stamped(registration("r1"), OLD),
        stamped(registration("r2"), OLD),
        stamped(registration("r3", { status: "cancelled_by_admin" }), RECENT),
      ],
      assignments: [assignment("j1"), assignment("j2")],
      scores: [
        stamped(score("j1", "r1", "c1", 4), OLD),
        stamped(score("j2", "r2", "c1", 6, false), RECENT),
      ],
    });
    return {
      log,
      deps: { ...(deps as object), scoringActivityLog: log } as never,
    };
  };

  test("the first poll brings every listed row, without activity", async () => {
    const { deps, log } = setup();
    log.scoringChanged({ registrationId: "r2", kind: "draft", actorSubject: "j2" });
    const result = await getScoringBoardChangesFn(scope, admin, deps);
    expect(result.cursor).toEqual(NOW);
    expect(result.changes.map((p) => p.registrationId)).toEqual(["r1", "r2"]);
    expect(result.activity).toEqual([]);
  });

  test("later polls bring only the rows changed since, as the board lists them", async () => {
    const { deps } = setup();
    const result = await getScoringBoardChangesFn(
      { ...scope, since: SINCE },
      juror,
      deps,
    );
    // Another juror's draft on r2 changed its stamp; the row is the juror's own view.
    expect(result.changes.map((p) => p.registrationId)).toEqual(["r2"]);
    expect(result.changes[0]!.myScores).toEqual({});
    expect(result.removed).toEqual(["r3"]);
    expect(result.activity).toEqual([]);
  });

  test("organizers get who changed what on the listed participants", async () => {
    const { deps, log } = setup();
    log.scoringChanged({ registrationId: "r2", kind: "draft", actorSubject: "j2" });
    log.scoringChanged({
      registrationId: "r1",
      kind: "corrected",
      actorSubject: "boss",
      jurySubject: "j1",
    });
    log.scoringChanged({ registrationId: "elsewhere", kind: "finished", actorSubject: "j9" });
    const result = await getScoringBoardChangesFn(
      { ...scope, since: SINCE },
      admin,
      deps,
    );
    expect(
      result.activity.map(({ id, code, kind, actorName, juryName }) => ({
        id,
        code,
        kind,
        actorName,
        juryName,
      })),
    ).toEqual([
      { id: 1, code: "102", kind: "draft", actorName: "Name of j2", juryName: null },
      { id: 2, code: "101", kind: "corrected", actorName: "Name of boss", juryName: "Name of j1" },
    ]);
  });

  test("refuses a juror outside the scope", async () => {
    const { deps } = setup();
    await expect(
      getScoringBoardChangesFn(scope, { ...juror, subject: "stranger" }, deps),
    ).rejects.toBeInstanceOf(ScoringAccessError);
  });
});

describe("createInMemoryScoringActivityLog", () => {
  test("keeps changes for a few minutes, with growing ids", () => {
    let now = NOW.getTime();
    const log = createInMemoryScoringActivityLog(() => now);
    log.scoringChanged({ registrationId: "r1", kind: "draft", actorSubject: "j1" });
    now += 60_000;
    log.scoringChanged({ registrationId: "r2", kind: "finished", actorSubject: "j1" });
    expect(log.since(new Date(NOW.getTime() + 1)).map((e) => e.id)).toEqual([2]);
    now += 10 * 60_000;
    expect(log.since(new Date(0)).map((e) => e.id)).toEqual([2]);
    now += 60_000;
    expect(log.since(new Date(0))).toEqual([]);
  });
});
