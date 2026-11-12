import { describe, expect, test } from "bun:test";
import {
  getCategoryResultsFn,
  getSubcategoryResultsFn,
  SubcategoryNotFoundError,
} from "../../src/app/scoring/getCategoryResultsFn";
import { ScoringAccessError } from "../../src/app/scoring/juryScoringFns";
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
  Subcategory,
  SubcategoryRepository,
} from "../../src/core";

const reg = (
  id: string,
  categoryId: string,
  subcategoryId: string | null,
  turnedInAt: Date | null = new Date("2026-01-01T00:00:00Z"),
  status = "confirmed",
) =>
  ({
    id,
    eventId: "e1",
    categoryId,
    subcategoryId,
    turnedInAt,
    status,
  }) as unknown as Registration;

const crit = (
  id: string,
  subcategoryId: string | null,
  phaseId: string | null = null,
) =>
  ({
    id,
    eventId: "e1",
    categoryId: "cat",
    subcategoryId,
    phaseId,
    name: id,
    maxPoints: 10,
    isAutomatic: false,
    position: 0,
  }) as unknown as Criterion;

const score = (
  registrationId: string,
  criterionId: string,
  jury: string,
  value: number,
) =>
  ({
    id: `${registrationId}-${criterionId}-${jury}`,
    registrationId,
    criterionId,
    jurySubject: jury,
    value,
    isFinished: true,
    source: "jury",
  }) as unknown as Score;

function makeDeps(opts: {
  registrations: Registration[];
  criteria: Criterion[];
  scores: Score[];
  subcategories?: Record<string, Subcategory>;
  currentPhaseId?: string | null;
  phases?: Phase[];
  topN?: number | null;
  assignments?: Pick<JuryAssignment, "categoryId" | "subcategoryId" | "jurySubject">[];
  /** The category is scored by Participant group. */
  isGroup?: boolean;
  groups?: { id: string; name: string }[];
  /** Registrations marked „Няма да дойде“. */
  notComing?: string[];
}) {
  return {
    juryAssignmentRepository: {
      listByJury: async (_eventId: string, jurySubject: string) =>
        (opts.assignments ?? []).filter((a) => a.jurySubject === jurySubject),
    } as unknown as JuryAssignmentRepository,
    registrationRepository: {
      listByEvent: async () => opts.registrations.map(withMainParticipation),
    } as unknown as RegistrationRepository,
    categoryRepository: {
      get: async () => (opts.isGroup ? { isGroup: true } : null),
    } as unknown as CategoryRepository,
    participantGroupRepository: {
      listByEventCategory: async () => opts.groups ?? [],
    } as never,
    participantLogisticsRepository: {
      listByEvent: async () =>
        (opts.notComing ?? []).map((registrationId) => ({
          registrationId,
          willAttend: false,
        })),
    } as never,
    criterionRepository: {
      listByEventCategory: async () => opts.criteria,
    } as unknown as CriterionRepository,
    scoreRepository: {
      listByRegistrationIds: async (ids: string[]) =>
        opts.scores.filter((s) => ids.includes(s.registrationId)),
    } as unknown as ScoreRepository,
    eventScoringConfigRepository: {
      findScope: async () =>
        ({
          maxExaminers: 1,
          topN: opts.topN ?? null,
        }) as unknown as EventScoringConfig,
    } as unknown as EventScoringConfigRepository,
    subcategoryRepository: {
      get: async (id: string) => opts.subcategories?.[id] ?? null,
    } as unknown as SubcategoryRepository,
    eventRepository: {
      get: async () =>
        ({ currentPhaseId: opts.currentPhaseId ?? null }) as unknown as Event,
    } as unknown as EventRepository,
    phaseRepository: {
      get: async (id: string) =>
        opts.phases?.find((phase) => phase.id === id) ?? null,
      listByEvent: async () => opts.phases ?? [],
    } as unknown as PhaseRepository,
  };
}

describe("category results", () => {
  test("ranks category participants and excludes other categories", async () => {
    const deps = makeDeps({
      registrations: [
        reg("r1", "cat", null),
        reg("r2", "cat", "sub"),
        reg("r3", "other", null),
      ],
      criteria: [crit("cc1", null), crit("cs1", "sub")],
      scores: [score("r1", "cc1", "j1", 8)],
    });

    const { criteria, results } = await getCategoryResultsFn(
      { eventId: "e1", categoryId: "cat" },
      deps,
    );

    // Category-level criteria only.
    expect(criteria.map((c) => c.id)).toEqual(["cc1"]);
    // r1 and r2 are in the category; r3 is excluded entirely.
    expect(results.participants.map((p) => p.registrationId).sort()).toEqual([
      "r1",
      "r2",
    ]);
    // r1 is official (1 examiner finished); r2 has no category scores -> pending.
    expect(results.ranking.map((p) => p.registrationId)).toEqual(["r1"]);
    expect(results.ranking[0].total).toBe(8);
    expect(results.ranking[0].rank).toBe(1);
  });

  test("subcategory results resolve the category and use subcategory criteria", async () => {
    const deps = makeDeps({
      registrations: [reg("r1", "cat", null), reg("r2", "cat", "sub")],
      criteria: [crit("cc1", null), crit("cs1", "sub")],
      scores: [score("r2", "cs1", "j1", 9)],
      subcategories: {
        sub: { id: "sub", categoryId: "cat" } as unknown as Subcategory,
      },
    });

    const { scope, criteria, results } = await getSubcategoryResultsFn(
      { eventId: "e1", subcategoryId: "sub" },
      deps,
    );

    expect(scope.categoryId).toBe("cat");
    expect(criteria.map((c) => c.id)).toEqual(["cs1"]); // subcategory criteria
    expect(results.participants.map((p) => p.registrationId)).toEqual(["r2"]);
    expect(results.ranking[0].total).toBe(9);
  });

  test("throws for an unknown subcategory", async () => {
    const deps = makeDeps({ registrations: [], criteria: [], scores: [] });
    await expect(
      getSubcategoryResultsFn({ eventId: "e1", subcategoryId: "nope" }, deps),
    ).rejects.toBeInstanceOf(SubcategoryNotFoundError);
  });

  test("excludes registrations whose work has not been turned in", async () => {
    const deps = makeDeps({
      registrations: [
        reg("turned-in", "cat", null),
        reg("not-turned-in", "cat", null, null),
      ],
      criteria: [crit("cc1", null)],
      scores: [score("not-turned-in", "cc1", "j1", 10)],
    });

    const { results, registrations } = await getCategoryResultsFn(
      { eventId: "e1", categoryId: "cat" },
      deps,
    );

    expect(results.participants.map((p) => p.registrationId)).toEqual([
      "turned-in",
    ]);
    expect(registrations.map((r) => r.id)).toEqual(["turned-in"]);
  });

  test("a cancelled or substituted registration that turned in is not ranked", async () => {
    const deps = makeDeps({
      registrations: [
        reg("active", "cat", null),
        reg("cancelled", "cat", null, new Date("2026-01-01T00:00:00Z"), "cancelled_by_admin"),
        reg("left", "cat", null, new Date("2026-01-01T00:00:00Z"), "cancelled_by_participant"),
      ],
      criteria: [crit("cc1", null)],
      scores: [
        score("active", "cc1", "j1", 5),
        score("cancelled", "cc1", "j1", 10),
        score("left", "cc1", "j1", 9),
      ],
    });

    const { results, registrations } = await getCategoryResultsFn(
      { eventId: "e1", categoryId: "cat" },
      deps,
    );

    expect(results.participants.map((p) => p.registrationId)).toEqual(["active"]);
    expect(registrations.map((r) => r.id)).toEqual(["active"]);
  });

  test("a cancelled registration is not counted for Top-N", async () => {
    const phases = [
      { id: "p1", order: 1, topNOnly: false },
      { id: "p2", order: 2, topNOnly: true },
    ] as unknown as Phase[];
    const deps = makeDeps({
      registrations: [
        reg("r1", "cat", null),
        reg("gone", "cat", null, new Date("2026-01-01T00:00:00Z"), "cancelled_by_admin"),
        reg("r2", "cat", null),
      ],
      criteria: [crit("base", null, "p1"), crit("final", null, "p2")],
      scores: [
        score("gone", "base", "j1", 10),
        score("r1", "base", "j1", 9),
        score("r2", "base", "j1", 8),
      ],
      currentPhaseId: "p2",
      phases,
      topN: 2,
    });

    const { results } = await getCategoryResultsFn(
      { eventId: "e1", categoryId: "cat" },
      deps,
    );

    expect(results.topNRegistrationIds).toEqual(["r1", "r2"]);
  });

  test("freezes Top-N membership before the current Top-N phase", async () => {
    const phases = [
      { id: "p1", order: 1, topNOnly: false },
      { id: "p2", order: 2, topNOnly: true },
    ] as unknown as Phase[];
    const deps = makeDeps({
      registrations: [
        reg("r1", "cat", null),
        reg("r2", "cat", null),
        reg("r3", "cat", null),
      ],
      criteria: [crit("base", null, "p1"), crit("final", null, "p2")],
      scores: [
        score("r1", "base", "j1", 10),
        score("r1", "final", "j1", 0),
        score("r2", "base", "j1", 9),
        score("r2", "final", "j1", 5),
        score("r3", "base", "j1", 8),
        score("r3", "final", "j1", 10),
      ],
      currentPhaseId: "p2",
      phases,
      topN: 2,
    });

    const { results } = await getCategoryResultsFn(
      { eventId: "e1", categoryId: "cat" },
      deps,
    );

    expect(results.topNRegistrationIds).toEqual(["r1", "r2"]);
    expect(
      results.ranking.map((participant) => participant.registrationId),
    ).toEqual(["r2", "r1", "r3"]);
    expect(
      results.participants.map((participant) => participant.registrationId),
    ).toEqual(["r1", "r2", "r3"]);
    // r3 did not qualify but took part in the earlier phase: with only its
    // criteria it is official and placed after the qualified (before: no place).
    expect(
      results.participants.find(
        (participant) => participant.registrationId === "r3",
      )?.rank,
    ).toBe(3);
  });

  test("a Top-N set for the whole category advances each division on its own", async () => {
    const deps = {
      ...makeDeps({
        registrations: [
          reg("r1", "cat", "sub-a"),
          reg("r2", "cat", "sub-a"),
          reg("r3", "cat", "sub-b"),
          reg("r4", "cat", "sub-b"),
        ],
        criteria: [crit("base", null, "p1"), crit("final", null, "p2")],
        scores: [
          score("r1", "base", "j1", 10),
          score("r2", "base", "j1", 9),
          score("r3", "base", "j1", 5),
          score("r4", "base", "j1", 4),
        ],
        currentPhaseId: "p2",
        phases: [
          { id: "p1", order: 1, topNOnly: false },
          { id: "p2", order: 2, topNOnly: true },
        ] as unknown as Phase[],
        subcategories: {
          "sub-a": { id: "sub-a", categoryId: "cat" },
          "sub-b": { id: "sub-b", categoryId: "cat" },
        } as never,
      }),
      eventScoringConfigRepository: {
        findScope: async (_event: string, _category: string, subcategory: string | null) =>
          subcategory ? null : { maxExaminers: 1, topN: 1 },
      } as unknown as EventScoringConfigRepository,
    };

    const topOf = async (subcategoryId: string) =>
      (await getSubcategoryResultsFn({ eventId: "e1", subcategoryId }, deps)).results
        .topNRegistrationIds;

    expect(await topOf("sub-a")).toEqual(["r1"]);
    expect(await topOf("sub-b")).toEqual(["r3"]);
  });

  test("a juror reads only categories they have an assignment in", async () => {
    const deps = makeDeps({
      registrations: [reg("r1", "cat", null)],
      criteria: [crit("cc1", null)],
      scores: [],
      subcategories: {
        sub: { id: "sub", categoryId: "cat" } as unknown as Subcategory,
      },
      assignments: [
        { jurySubject: "j1", categoryId: "cat", subcategoryId: "sub" },
        { jurySubject: "j2", categoryId: "other", subcategoryId: null },
      ],
    });

    // Assigned to a subcategory: that subcategory and the category's table.
    await getSubcategoryResultsFn(
      { eventId: "e1", subcategoryId: "sub", jurySubject: "j1" },
      deps,
    );
    await getCategoryResultsFn(
      { eventId: "e1", categoryId: "cat", jurySubject: "j1" },
      deps,
    );
    // Assigned elsewhere or nowhere: refused.
    for (const jurySubject of ["j2", "nobody"]) {
      await expect(
        getCategoryResultsFn({ eventId: "e1", categoryId: "cat", jurySubject }, deps),
      ).rejects.toBeInstanceOf(ScoringAccessError);
      await expect(
        getSubcategoryResultsFn(
          { eventId: "e1", subcategoryId: "sub", jurySubject },
          deps,
        ),
      ).rejects.toBeInstanceOf(ScoringAccessError);
    }
  });
});
