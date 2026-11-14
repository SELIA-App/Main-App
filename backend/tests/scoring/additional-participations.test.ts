import { fakeCategoryLabelRepository } from "../support/category-labels";
import { describe, expect, test } from "bun:test";
import { NotComingLockedError } from "../../src/app/accommodation/logisticsFns";
import { setRegistrationTurnedInFn } from "../../src/app/registration/turnInFns";
import { computeCategoryResults } from "../../src/app/scoring/computeCategoryResults";
import { getCategoryResultsFn } from "../../src/app/scoring/getCategoryResultsFn";
import { importAutomaticScoresFn } from "../../src/app/scoring/importAutomaticScoresFn";
import {
  ingestExternalScoresFn,
  IngestValidationError,
} from "../../src/app/scoring/ingestExternalScoresFn";
import {
  correctMyScoresFn,
  finishScoresFn,
  ScoreValidationError,
  submitScoresFn,
  WorkNotTurnedInError,
} from "../../src/app/scoring/juryScoringFns";
import {
  assignRegistrationToGroupFn,
  GroupCategoryMismatchError,
  listParticipantGroupsFn,
} from "../../src/app/scoring/participantGroupFns";
import {
  getScoringBoardChangesFn,
  getScoringBoardFn,
} from "../../src/app/scoring/scoringBoardFns";
import { NotInCategoryError } from "../../src/app/scoring/scoringUnit";
import { getTopNQualification } from "../../src/app/scoring/topNQualification";
import { participationIn } from "../../src/core";
import {
  additionalParticipationOf,
  fakeParticipationRepository,
  withMainParticipation,
} from "../support/participations";
import type { Category, Criterion, Registration, Score } from "../../src/core";

const NOW = new Date("2026-11-14T10:00:00Z");
const HOUR = 3_600_000;
const TURNED_IN = new Date("2026-11-14T08:00:00Z");

/** Categories: `main` and `extra` are individual; `ga` and `gb` are group categories. */
const CATEGORY_IDS = ["main", "extra", "ga", "gb"] as const;
const GROUP_CATEGORIES = new Set(["ga", "gb"]);
const CRITERION_OF: Record<string, string> = {
  main: "c-main",
  extra: "c-extra",
  ga: "c-ga",
  gb: "c-gb",
};
const GROUPS = [
  { id: "ga1", eventId: "e1", categoryId: "ga", name: "Ракета" },
  { id: "ga2", eventId: "e1", categoryId: "ga", name: "Комета" },
  { id: "gb1", eventId: "e1", categoryId: "gb", name: "Звезда" },
  { id: "gb2", eventId: "e1", categoryId: "gb", name: "Луна" },
];

interface Part {
  categoryId: string;
  groupId?: string;
  turnedIn?: boolean;
}

/** A person whose first participation is the main one. */
function person(
  id: string,
  main: Part | null,
  additional: Part[] = [],
  fields: { status?: string } = {},
): Registration {
  const registration = withMainParticipation({
    id,
    eventId: "e1",
    code: id.replace("r", "10"),
    logtoSubject: `user-${id}`,
    status: "confirmed",
    categoryId: main?.categoryId ?? null,
    subcategoryId: null,
    participantGroupId: main?.groupId ?? null,
    turnedInAt: main?.turnedIn ? TURNED_IN : null,
    updatedAt: NOW,
    ...fields,
  }) as unknown as Registration;
  additional.forEach((part, index) => {
    registration.participations.push(
      additionalParticipationOf(id, `${id}-add${index}`, part.categoryId, {
        participantGroupId: part.groupId ?? null,
        turnedInAt: part.turnedIn ? TURNED_IN : null,
      }),
    );
  });
  return registration;
}

const score = (
  registrationId: string,
  category: string,
  value: number,
  fields: Partial<Score> = {},
): Score =>
  ({
    id: `s-${registrationId}-${category}`,
    registrationId,
    criterionId: CRITERION_OF[category],
    jurySubject: "j1",
    value,
    isFinished: true,
    source: "jury",
    updatedAt: NOW,
    ...fields,
  }) as Score;

/** A small in-memory event with four categories, two of them group categories. */
function world(opts: {
  registrations: Registration[];
  scores?: Score[];
  notComing?: string[];
  topN?: Record<string, number>;
  automatic?: string[];
  deadlines?: Record<string, Date>;
  /** When logistics last changed for everyone (default: NOW). */
  logisticsAt?: Date;
}) {
  const registrations = opts.registrations;
  const scores: Score[] = [...(opts.scores ?? [])];
  const categories = CATEGORY_IDS.map(
    (id) =>
      ({
        id,
        eventId: "e1",
        name: id,
        isGroup: GROUP_CATEGORIES.has(id),
        maxGroupSize: null,
        groupFormingDeadline: opts.deadlines?.[id] ?? null,
      }) as unknown as Category,
  );
  const criteria = CATEGORY_IDS.map(
    (categoryId) =>
      ({
        id: CRITERION_OF[categoryId],
        eventId: "e1",
        categoryId,
        subcategoryId: null,
        phaseId: null,
        name: `Критерий ${categoryId}`,
        maxPoints: 10,
        isAutomatic: (opts.automatic ?? []).includes(categoryId),
        position: 0,
      }) as Criterion,
  );
  let seq = 0;
  const notComing = opts.notComing ?? [];
  const deps = {
    categoryRepository: {
      get: async (id: string) => categories.find((c) => c.id === id) ?? null,
    },
    registrationRepository: {
      get: async (id: string) => registrations.find((r) => r.id === id) ?? null,
      listByEvent: async () => registrations,
    },
    participationRepository: fakeParticipationRepository(
      () => registrations as never,
    ),
    categoryLabelRepository: fakeCategoryLabelRepository([]),
    participantGroupRepository: {
      get: async (id: string) => GROUPS.find((g) => g.id === id) ?? null,
      listByEventCategory: async (_e: string, categoryId: string) =>
        GROUPS.filter((g) => g.categoryId === categoryId),
      findByExternalId: async () => null,
    },
    participantLogisticsRepository: {
      findByRegistration: async (id: string) =>
        notComing.includes(id) ? { registrationId: id, willAttend: false } : null,
      listByEvent: async () =>
        registrations.map((r) => ({
          registrationId: r.id,
          arrivedAt: NOW,
          willAttend: !notComing.includes(r.id),
          updatedAt: opts.logisticsAt ?? NOW,
        })),
    },
    scoreRepository: {
      listByRegistration: async (id: string) =>
        scores.filter((s) => s.registrationId === id),
      listByRegistrationIds: async (ids: string[]) =>
        scores.filter((s) => ids.includes(s.registrationId)),
      upsertScore: async (input: Omit<Score, "id" | "createdAt" | "updatedAt">) => {
        const existing = scores.find(
          (s) =>
            s.registrationId === input.registrationId &&
            s.criterionId === input.criterionId &&
            s.jurySubject === input.jurySubject,
        );
        if (existing) return Object.assign(existing, input);
        const row = { id: `n${++seq}`, updatedAt: NOW, ...input } as Score;
        scores.push(row);
        return row;
      },
      replaceAutomaticScore: async (
        input: Omit<Score, "id" | "createdAt" | "updatedAt">,
      ) => {
        const row = { id: `n${++seq}`, updatedAt: NOW, ...input } as Score;
        scores.push(row);
        return row;
      },
      delete: async (id: string) => {
        scores.splice(
          scores.findIndex((s) => s.id === id),
          1,
        );
      },
    },
    criterionRepository: {
      get: async (id: string) => criteria.find((c) => c.id === id) ?? null,
      listByEventCategory: async (_e: string, categoryId: string) =>
        criteria.filter((c) => c.categoryId === categoryId),
    },
    eventScoringConfigRepository: {
      findScope: async (_e: string, categoryId: string) => ({
        pointStep: 0.5,
        maxExaminers: 1,
        topN: opts.topN?.[categoryId] ?? null,
      }),
      listByEvent: async () => [],
    },
    juryAssignmentRepository: {
      listByJury: async (_e: string, subject: string) =>
        subject === "j1"
          ? CATEGORY_IDS.map((categoryId) => ({
              jurySubject: "j1",
              eventId: "e1",
              categoryId,
              subcategoryId: null,
              phaseId: null,
            }))
          : [],
      listByEvent: async () => [],
    },
    eventRepository: {
      get: async () => ({
        id: "e1",
        currentPhaseId: null,
        startsAt: new Date(Date.now() - HOUR),
        endsAt: new Date(Date.now() + HOUR),
      }),
    },
    phaseRepository: { get: async () => null, listByEvent: async () => [] },
    subcategoryRepository: {
      get: async (id: string) => ({ id, name: `Клас ${id}`, categoryId: "main" }),
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async (subject: string) => ({ givenName: `Име ${subject}` }),
    },
  };
  return { deps: deps as never, registrations, scores };
}

const viewer = { subject: "j1", isAdmin: false, now: new Date() };
const boardOf = (deps: never, categoryId: string) =>
  getScoringBoardFn({ eventId: "e1", categoryId, subcategoryId: null }, viewer, deps);
const turnedInOf = (registration: Registration, categoryId: string) =>
  participationIn(registration, categoryId)?.turnedInAt ?? null;
const resultsOf = (deps: never, categoryId: string) =>
  getCategoryResultsFn({ eventId: "e1", categoryId }, deps);

describe("the board looks at each person through their participation in the category", () => {
  test("an additional participant is on the additional category's board, not the main one's", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }),
        person("r2", { categoryId: "main", turnedIn: true }, [
          { categoryId: "extra", turnedIn: true },
        ]),
        person("r3", { categoryId: "extra", turnedIn: true }),
      ],
    });
    const main = await boardOf(deps, "main");
    const extra = await boardOf(deps, "extra");
    expect(main.participants.map((p) => p.registrationId)).toEqual(["r1", "r2"]);
    expect(extra.participants.map((p) => p.registrationId)).toEqual(["r2", "r3"]);
  });

  test("the row carries the turn-in of that category's participation", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [{ categoryId: "extra" }]),
      ],
    });
    expect((await boardOf(deps, "main")).participants[0]?.turnedIn).toBe(true);
    expect((await boardOf(deps, "extra")).participants[0]?.turnedIn).toBe(false);
  });

  test("only the category's own scores count on its board", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [
          { categoryId: "extra", turnedIn: true },
        ]),
      ],
      scores: [score("r1", "main", 9), score("r1", "extra", 4)],
    });
    expect((await boardOf(deps, "main")).participants[0]?.total).toBe(9);
    expect((await boardOf(deps, "extra")).participants[0]?.total).toBe(4);
  });

  test("a person cancelled with an additional participation is on no board", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [
          { categoryId: "extra", turnedIn: true },
        ], { status: "cancelled_by_admin" }),
        person("r2", { categoryId: "main", turnedIn: true }),
      ],
    });
    expect((await boardOf(deps, "main")).participants.map((p) => p.registrationId)).toEqual(["r2"]);
    expect((await boardOf(deps, "extra")).participants).toEqual([]);
  });

  test("the board's changes follow the category: another category's turn-in does not stamp the row", async () => {
    const old = new Date("2026-01-01T00:00:00Z");
    const registrations = [
      person("r1", { categoryId: "main", turnedIn: true }, [{ categoryId: "extra" }]),
    ];
    registrations[0]!.updatedAt = old;
    registrations[0]!.participations[0]!.updatedAt = old;
    // Only the additional participation changed, just now.
    registrations[0]!.participations[1]!.updatedAt = new Date();
    const { deps } = world({ registrations, logisticsAt: old });
    const since = new Date(Date.now() - 60_000);
    const feed = (categoryId: string) =>
      getScoringBoardChangesFn(
        { eventId: "e1", categoryId, subcategoryId: null, since },
        viewer,
        { ...(deps as object), scoringActivityLog: { since: () => [] } } as never,
      );
    expect((await feed("extra")).changes.map((p) => p.registrationId)).toEqual(["r1"]);
    expect((await feed("main")).changes).toEqual([]);
  });
});

describe("ranking and Top-N by participation", () => {
  test("an additional participant is ranked in the additional category and not in the main one", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }),
        person("r2", { categoryId: "main", turnedIn: true }, [
          { categoryId: "extra", turnedIn: true },
        ]),
        person("r3", { categoryId: "extra", turnedIn: true }),
      ],
      scores: [
        score("r1", "main", 5),
        score("r2", "main", 8),
        score("r2", "extra", 6),
        score("r3", "extra", 9),
      ],
    });
    const main = await resultsOf(deps, "main");
    const extra = await resultsOf(deps, "extra");
    expect(main.registrations.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(main.results.ranking.map((p) => [p.registrationId, p.rank])).toEqual([
      ["r2", 1],
      ["r1", 2],
    ]);
    expect(extra.registrations.map((r) => r.id)).toEqual(["r2", "r3"]);
    expect(extra.results.ranking.map((p) => [p.registrationId, p.rank])).toEqual([
      ["r3", 1],
      ["r2", 2],
    ]);
  });

  test("a participation that is not turned in is not ranked, even if the person's main one is", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [{ categoryId: "extra" }]),
      ],
      scores: [score("r1", "main", 5)],
    });
    expect((await resultsOf(deps, "extra")).registrations).toEqual([]);
  });

  test("a cancelled person with an additional participation is in no ranking or Top-N", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [
          { categoryId: "extra", turnedIn: true },
        ], { status: "cancelled_by_participant" }),
        person("r2", { categoryId: "extra", turnedIn: true }),
      ],
      scores: [score("r1", "extra", 10), score("r2", "extra", 3)],
      topN: { extra: 1 },
    });
    const extra = await resultsOf(deps, "extra");
    expect(extra.registrations.map((r) => r.id)).toEqual(["r2"]);
    expect(extra.results.topNRegistrationIds).toEqual(["r2"]);
    const qualification = await getTopNQualification(
      { eventId: "e1", categoryId: "extra", subcategoryId: null },
      deps,
    );
    expect(qualification.registrationIds.has("r1")).toBe(false);
  });
});

describe("a group with a member marked „Няма да дойде“", () => {
  const registrations = () => [
    person("a1", { categoryId: "ga", groupId: "ga1", turnedIn: true }),
    person("a2", { categoryId: "ga", groupId: "ga1", turnedIn: true }),
    person("b1", { categoryId: "ga", groupId: "ga2", turnedIn: true }),
    person("c1", { categoryId: "ga", groupId: "ga2", turnedIn: true }),
  ];
  const scores = [
    score("a1", "ga", 9),
    score("a2", "ga", 9),
    score("b1", "ga", 7),
    score("c1", "ga", 7),
  ];

  test("has no place, the other groups' places are computed without it, and it is flagged", async () => {
    const { deps } = world({ registrations: registrations(), scores, notComing: ["a2"] });
    const results = await resultsOf(deps, "ga");
    expect(results.results.ranking.map((p) => [p.registrationId, p.rank])).toEqual([
      ["b1", 1],
      ["c1", 1],
    ]);
    expect(results.results.participants.find((p) => p.registrationId === "a1")?.rank).toBeNull();
    expect(results.groups.map((g) => [g.id, g.awaitingFix])).toEqual([
      ["ga1", true],
      ["ga2", false],
    ]);
  });

  test("a fixed group takes its place back", async () => {
    const { deps } = world({ registrations: registrations(), scores });
    const results = await resultsOf(deps, "ga");
    expect(results.results.ranking.map((p) => [p.registrationId, p.rank])).toEqual([
      ["a1", 1],
      ["a2", 1],
      ["b1", 2],
      ["c1", 2],
    ]);
    expect(results.groups.every((g) => !g.awaitingFix)).toBe(true);
  });

  test("still counts for Top-N, so another group does not take its slot", async () => {
    const { deps } = world({
      registrations: registrations(),
      scores,
      notComing: ["a2"],
      topN: { ga: 1 },
    });
    const results = await resultsOf(deps, "ga");
    expect([...results.results.topNRegistrationIds].sort()).toEqual(["a1", "a2"]);
  });

  test("the engine leaves such registrations out of the places but not out of Top-N", () => {
    const result = computeCategoryResults({
      registrationIds: ["a1", "a2", "b1"],
      criteria: [{ id: "c1", phaseId: null, isAutomatic: false }],
      scores: [
        { registrationId: "a1", criterionId: "c1", jurySubject: "j", value: 9, isFinished: true, source: "jury" },
        { registrationId: "a2", criterionId: "c1", jurySubject: "j", value: 9, isFinished: true, source: "jury" },
        { registrationId: "b1", criterionId: "c1", jurySubject: "j", value: 5, isFinished: true, source: "jury" },
      ],
      maxExaminers: 1,
      topN: 1,
      groupOf: { a1: "A", a2: "A", b1: "B" },
      noPlaceRegistrationIds: ["a1", "a2"],
    });
    expect(result.ranking.map((p) => [p.registrationId, p.rank])).toEqual([["b1", 1]]);
    expect(result.topNRegistrationIds.sort()).toEqual(["a1", "a2"]);
  });

  test("an individual marked after being scored stays ranked, as before", async () => {
    const { deps } = world({
      registrations: [person("r1", { categoryId: "main", turnedIn: true })],
      scores: [score("r1", "main", 8)],
      notComing: ["r1"],
    });
    const results = await resultsOf(deps, "main");
    expect(results.results.ranking.map((p) => [p.registrationId, p.rank])).toEqual([["r1", 1]]);
  });
});

describe("turn-in per participation", () => {
  const turnIn = (deps: never, id: string, turnedIn: boolean, categoryId?: string) =>
    setRegistrationTurnedInFn(id, turnedIn, deps, "staff", categoryId);

  test("without a category it is the main participation, as before", async () => {
    const { deps, registrations } = world({
      registrations: [person("r1", { categoryId: "main" }, [{ categoryId: "extra" }])],
    });
    await turnIn(deps, "r1", true);
    expect(turnedInOf(registrations[0]!, "main")).not.toBeNull();
    expect(turnedInOf(registrations[0]!, "extra")).toBeNull();
  });

  test("turning in one category leaves the other untouched, and clearing too", async () => {
    const { deps, registrations } = world({
      registrations: [person("r1", { categoryId: "main" }, [{ categoryId: "extra" }])],
    });
    await turnIn(deps, "r1", true, "extra");
    expect(turnedInOf(registrations[0]!, "main")).toBeNull();
    expect(turnedInOf(registrations[0]!, "extra")).not.toBeNull();
    await turnIn(deps, "r1", true, "main");
    await turnIn(deps, "r1", false, "extra");
    expect(turnedInOf(registrations[0]!, "main")).not.toBeNull();
    expect(turnedInOf(registrations[0]!, "extra")).toBeNull();
  });

  test("a category the person does not take part in is refused", async () => {
    const { deps } = world({ registrations: [person("r1", { categoryId: "main" })] });
    await expect(turnIn(deps, "r1", true, "extra")).rejects.toBeInstanceOf(NotInCategoryError);
  });

  test("a group turns in together within its category only", async () => {
    const { deps, registrations } = world({
      registrations: [
        person("r1", { categoryId: "ga", groupId: "ga1" }, [{ categoryId: "gb", groupId: "gb1" }]),
        person("r2", { categoryId: "ga", groupId: "ga1" }),
        person("r3", { categoryId: "gb", groupId: "gb1" }),
      ],
    });
    const result = await turnIn(deps, "r1", true, "gb");
    expect(result?.memberIds).toEqual(["r1", "r3"]);
    expect(turnedInOf(registrations[0]!, "gb")).not.toBeNull();
    expect(turnedInOf(registrations[2]!, "gb")).not.toBeNull();
    expect(turnedInOf(registrations[0]!, "ga")).toBeNull();
    expect(turnedInOf(registrations[1]!, "ga")).toBeNull();
  });

  test("clearing a group's turn-in looks only at that category's scores", async () => {
    const { deps, registrations } = world({
      registrations: [
        person("r1", { categoryId: "ga", groupId: "ga1", turnedIn: true }, [
          { categoryId: "gb", groupId: "gb1", turnedIn: true },
        ]),
      ],
      scores: [score("r1", "ga", 7)],
    });
    // gb has no scores: its turn-in can go while ga's group keeps its own.
    await turnIn(deps, "r1", false, "gb");
    expect(turnedInOf(registrations[0]!, "gb")).toBeNull();
    expect(turnedInOf(registrations[0]!, "ga")).not.toBeNull();
    await expect(turnIn(deps, "r1", false, "ga")).rejects.toThrow(/оценки/);
  });

  test("„Няма да дойде“ blocks every group the person is in", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "ga", groupId: "ga1" }, [{ categoryId: "gb", groupId: "gb1" }]),
        person("r2", { categoryId: "gb", groupId: "gb1" }),
      ],
      notComing: ["r1"],
    });
    await expect(turnIn(deps, "r2", true, "gb")).rejects.toBeInstanceOf(NotComingLockedError);
    await expect(turnIn(deps, "r1", true, "ga")).rejects.toBeInstanceOf(NotComingLockedError);
  });

  test("a participation in a group category without a group is blocked until one is assigned", async () => {
    const { deps } = world({
      registrations: [person("r1", { categoryId: "main" }, [{ categoryId: "gb" }])],
    });
    await expect(turnIn(deps, "r1", true, "gb")).rejects.toThrow(/няма група/);
    const board = await boardOf(deps, "gb");
    expect(board.participants[0]?.scoringBlocked).toBe("no_group");
  });
});

describe("jury scoring by participation", () => {
  test("the category comes from the scored criteria and the gate is that participation's", async () => {
    const { deps, scores } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [{ categoryId: "extra" }]),
      ],
    });
    // The main one is turned in, the additional one is not.
    await expect(
      submitScoresFn(
        { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "c-extra", value: 5 }] },
        deps,
      ),
    ).rejects.toBeInstanceOf(WorkNotTurnedInError);
    await submitScoresFn(
      { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "c-main", value: 5 }] },
      deps,
    );
    expect(scores.map((s) => s.criterionId)).toEqual(["c-main"]);
  });

  test("a criterion of a category the person is not in does not apply", async () => {
    const { deps } = world({
      registrations: [person("r1", { categoryId: "main", turnedIn: true })],
    });
    await expect(
      submitScoresFn(
        { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "c-extra", value: 5 }] },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoreValidationError);
  });

  test("scores of two categories in one call are refused", async () => {
    const { deps } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [
          { categoryId: "extra", turnedIn: true },
        ]),
      ],
    });
    await expect(
      submitScoresFn(
        {
          registrationId: "r1",
          jurySubject: "j1",
          items: [
            { criterionId: "c-main", value: 5 },
            { criterionId: "c-extra", value: 5 },
          ],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ScoreValidationError);
  });

  test("an additional participation is scored, finished and corrected on its own", async () => {
    const { deps, scores } = world({
      registrations: [
        person("r1", { categoryId: "main" }, [{ categoryId: "extra", turnedIn: true }]),
      ],
    });
    const base = { registrationId: "r1", jurySubject: "j1" };
    await submitScoresFn({ ...base, items: [{ criterionId: "c-extra", value: 6 }] }, deps);
    await finishScoresFn({ ...base, categoryId: "extra" }, deps);
    await correctMyScoresFn({ ...base, items: [{ criterionId: "c-extra", value: 7 }] }, deps);
    expect(scores.map((s) => [s.criterionId, s.value, s.isFinished])).toEqual([
      ["c-extra", 7, true],
    ]);
  });
});

describe("one person in two groups", () => {
  const people = () => [
    person("r1", { categoryId: "ga", groupId: "ga1", turnedIn: true }, [
      { categoryId: "gb", groupId: "gb1", turnedIn: true },
    ]),
    person("r2", { categoryId: "ga", groupId: "ga1", turnedIn: true }),
    person("r3", { categoryId: "gb", groupId: "gb1", turnedIn: true }),
    person("r4", { categoryId: "ga", groupId: "ga2", turnedIn: true }),
  ];

  test("each group has its own members and scores on the board", async () => {
    const { deps } = world({
      registrations: people(),
      scores: [score("r1", "ga", 8), score("r2", "ga", 8), score("r1", "gb", 3), score("r3", "gb", 3)],
    });
    const ga = await boardOf(deps, "ga");
    const gb = await boardOf(deps, "gb");
    expect(ga.participants.map((p) => [p.group?.name, p.group?.members.map((m) => m.registrationId), p.total])).toEqual([
      ["Ракета", ["r1", "r2"], 8],
      ["Комета", ["r4"], 0],
    ]);
    expect(gb.participants.map((p) => [p.group?.name, p.group?.members.map((m) => m.registrationId), p.total])).toEqual([
      ["Звезда", ["r1", "r3"], 3],
    ]);
  });

  test("a juror's score for one group is copied to that group's members only", async () => {
    const { deps, scores } = world({ registrations: people() });
    await submitScoresFn(
      { registrationId: "r3", jurySubject: "j1", items: [{ criterionId: "c-gb", value: 6 }] },
      deps,
    );
    expect(scores.map((s) => [s.registrationId, s.criterionId, s.value]).sort()).toEqual([
      ["r1", "c-gb", 6],
      ["r3", "c-gb", 6],
    ]);
  });

  test("the group lists of a category show only that category's membership", async () => {
    const { deps } = world({ registrations: people() });
    const ga = await listParticipantGroupsFn({ eventId: "e1", categoryId: "ga" }, deps);
    const gb = await listParticipantGroupsFn({ eventId: "e1", categoryId: "gb" }, deps);
    expect(ga.map((g) => [g.id, g.registrationIds])).toEqual([
      ["ga1", ["r1", "r2"]],
      ["ga2", ["r4"]],
    ]);
    expect(gb.map((g) => [g.id, g.registrationIds])).toEqual([
      ["gb1", ["r1", "r3"]],
      ["gb2", []],
    ]);
  });

  test("moving between groups of one category leaves the other category's group, scores and turn-in alone", async () => {
    const past = new Date(NOW.getTime() - HOUR);
    const { deps, registrations, scores } = world({
      registrations: people(),
      scores: [
        score("r1", "ga", 8),
        score("r2", "ga", 8),
        score("r1", "gb", 3),
        score("r3", "gb", 3),
        score("r4", "ga", 5),
      ],
      deadlines: { ga: past },
    });
    const admin = { isAdmin: true, now: NOW };
    await assignRegistrationToGroupFn({ registrationId: "r1", participantGroupId: "ga2" }, admin, deps);

    const r1 = registrations[0]!;
    expect(participationIn(r1, "ga")?.participantGroupId).toBe("ga2");
    // Took ga2's score (5) in place of ga1's (8), only for the ga criterion.
    expect(scores.find((s) => s.registrationId === "r1" && s.criterionId === "c-ga")?.value).toBe(5);
    // The other category is untouched.
    expect(participationIn(r1, "gb")?.participantGroupId).toBe("gb1");
    expect(turnedInOf(r1, "gb")).not.toBeNull();
    expect(scores.find((s) => s.registrationId === "r1" && s.criterionId === "c-gb")?.value).toBe(3);
    // And the group they left keeps its remaining member's score.
    expect(scores.find((s) => s.registrationId === "r2")?.value).toBe(8);

    // Taking them out of ga loses only ga's scores and turn-in.
    await assignRegistrationToGroupFn(
      { registrationId: "r1", participantGroupId: null, categoryId: "ga" },
      admin,
      deps,
    );
    expect(participationIn(r1, "ga")?.participantGroupId).toBeNull();
    expect(turnedInOf(r1, "ga")).toBeNull();
    expect(scores.filter((s) => s.registrationId === "r1").map((s) => s.criterionId)).toEqual(["c-gb"]);
    expect(participationIn(r1, "gb")?.participantGroupId).toBe("gb1");
  });

  test("a group is chosen by its own category: someone with no participation there is refused", async () => {
    const { deps } = world({ registrations: [person("r1", { categoryId: "main" })] });
    await expect(
      assignRegistrationToGroupFn(
        { registrationId: "r1", participantGroupId: "gb1" },
        { isAdmin: false, now: NOW },
        deps,
      ),
    ).rejects.toBeInstanceOf(GroupCategoryMismatchError);
  });

  test("an additional participation joins a group of its category, not touching the main one", async () => {
    const { deps, registrations } = world({
      registrations: [person("r1", { categoryId: "main" }, [{ categoryId: "gb" }])],
    });
    await assignRegistrationToGroupFn(
      { registrationId: "r1", participantGroupId: "gb2" },
      { isAdmin: false, now: NOW },
      deps,
    );
    expect(participationIn(registrations[0]!, "gb")?.participantGroupId).toBe("gb2");
    expect(participationIn(registrations[0]!, "main")?.participantGroupId).toBeNull();
  });
});

describe("external scores go to the right category", () => {
  const ingest = (deps: never, item: object) =>
    ingestExternalScoresFn(
      {
        eventId: "e1",
        systemSubject: "gitgate",
        source: "automatic",
        items: [item as never],
      },
      deps,
    );

  test("a registration is resolved through the criterion's category", async () => {
    const { deps, scores } = world({
      registrations: [
        person("r1", { categoryId: "main", turnedIn: true }, [{ categoryId: "extra" }]),
        person("r2", { categoryId: "main" }, [{ categoryId: "extra", turnedIn: true }]),
      ],
      automatic: ["extra"],
    });
    // r1 turned in only the main one: the extra criterion has nothing to land on.
    await expect(
      ingest(deps, { criterionId: "c-extra", registrationId: "r1", value: 4 }),
    ).rejects.toBeInstanceOf(IngestValidationError);
    // r2 turned in only the extra one, which is the criterion's category.
    await ingest(deps, { criterionId: "c-extra", registrationId: "r2", value: 4 });
    expect(scores.map((s) => [s.registrationId, s.criterionId])).toEqual([["r2", "c-extra"]]);
  });

  test("a group's score lands on its members of that category, not on the same people's other groups", async () => {
    const { deps, scores } = world({
      registrations: [
        person("r1", { categoryId: "ga", groupId: "ga1", turnedIn: true }, [
          { categoryId: "gb", groupId: "gb1", turnedIn: true },
        ]),
        person("r2", { categoryId: "ga", groupId: "ga1", turnedIn: true }),
        person("r3", { categoryId: "gb", groupId: "gb1", turnedIn: true }),
      ],
      automatic: ["gb"],
    });
    (deps as never as { participantGroupRepository: { findByExternalId: unknown } })
      .participantGroupRepository.findByExternalId = async () => GROUPS[2];
    await ingest(deps, { criterionId: "c-gb", participantGroupExternalId: "team", value: 7 });
    expect(scores.map((s) => s.registrationId).sort()).toEqual(["r1", "r3"]);
  });

  test("a group of another category than the criterion is refused", async () => {
    const { deps } = world({
      registrations: [person("r1", { categoryId: "ga", groupId: "ga1", turnedIn: true })],
      automatic: ["gb"],
    });
    (deps as never as { participantGroupRepository: { findByExternalId: unknown } })
      .participantGroupRepository.findByExternalId = async () => GROUPS[0];
    await expect(
      ingest(deps, { criterionId: "c-gb", participantGroupExternalId: "team", value: 7 }),
    ).rejects.toBeInstanceOf(IngestValidationError);
  });

  test("points inserted before the turn-in show on the board at once and in the ranking after it", async () => {
    const { deps, registrations } = world({
      registrations: [
        person("r1", { categoryId: "main" }, [{ categoryId: "extra" }]),
      ],
      automatic: ["extra"],
    });
    await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: [{ categoryId: "extra", criterionName: "Критерий extra" }],
        rows: [{ code: "101", points: "7,5" }],
        write: true,
      },
      deps,
    );

    const before = (await boardOf(deps, "extra")).participants[0];
    expect(before?.turnedIn).toBe(false);
    expect(before?.externalTotal).toBe(7.5);
    expect((await resultsOf(deps, "extra")).registrations).toEqual([]);

    participationIn(registrations[0]!, "extra")!.turnedInAt = TURNED_IN;
    const after = await resultsOf(deps, "extra");
    expect(after.registrations.map((r) => r.id)).toEqual(["r1"]);
    expect(
      after.results.participants.map((p) => [p.registrationId, p.externalTotal]),
    ).toEqual([["r1", 7.5]]);
  });

  test("the CSV import resolves people through the picked category's participation", async () => {
    const { deps, scores } = world({
      registrations: [
        person("r1", { categoryId: "main" }, [{ categoryId: "extra", turnedIn: true }]),
        person("r2", { categoryId: "main", turnedIn: true }),
      ],
      automatic: ["extra"],
    });
    const result = await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: [{ categoryId: "extra", criterionName: "Критерий extra" }],
        rows: [
          { code: "101", points: "5" },
          { code: "102", points: "6" },
        ],
        write: true,
      },
      deps,
    );
    expect(result.warnings).toEqual([
      { kind: "notInPickedCategories", categoryId: null, categoryName: null, items: ["102"] },
    ]);
    expect(scores.map((s) => s.registrationId)).toEqual(["r1"]);
  });
});
