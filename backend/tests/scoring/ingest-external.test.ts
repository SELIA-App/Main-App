import { describe, expect, test } from "bun:test";
import {
  importAutomaticScoresFn,
  ingestExternalScoresFn,
  IngestValidationError,
} from "../../src/app/scoring/ingestExternalScoresFn";
import { withMainParticipation } from "../support/participations";
import type {
  Category,
  CategoryRepository,
  Criterion,
  CriterionRepository,
  ParticipantGroup,
  ParticipantGroupRepository,
  Registration,
  RegistrationRepository,
  Score,
  ScoreRepository,
} from "../../src/core";

const AUTO = {
  id: "auto",
  eventId: "e1",
  categoryId: "cat",
  subcategoryId: null,
  phaseId: null,
  name: "Moodle",
  maxPoints: 20,
  isAutomatic: true,
  position: 0,
} as unknown as Criterion;

const JURY_CRIT = { ...AUTO, id: "jc", isAutomatic: false } as Criterion;

const reg = (
  id: string,
  groupId: string | null,
  turnedInAt: Date | null = new Date("2026-01-01T00:00:00Z"),
) =>
  ({
    id,
    code: id,
    eventId: "e1",
    categoryId: "cat",
    status: "confirmed",
    participantGroupId: groupId,
    turnedInAt,
  }) as unknown as Registration;

function makeDeps(opts: {
  criteria: Record<string, Criterion>;
  registrations: Registration[];
  groups: Record<string, ParticipantGroup>;
}) {
  const store: Score[] = [];
  const registrations = opts.registrations.map(withMainParticipation);
  const scoreRepository = {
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
        return existing;
      }
      const row = { id: `s${store.length + 1}`, ...input } as Score;
      store.push(row);
      return row;
    },
    replaceAutomaticScore: async (
      input: Omit<Score, "id" | "createdAt" | "updatedAt">,
    ) => {
      for (let index = store.length - 1; index >= 0; index -= 1) {
        const score = store[index];
        if (
          score.registrationId === input.registrationId &&
          score.criterionId === input.criterionId &&
          score.source !== "jury"
        ) {
          store.splice(index, 1);
        }
      }
      const row = { id: `s${store.length + 1}`, ...input } as Score;
      store.push(row);
      return row;
    },
  } as unknown as ScoreRepository;

  const deps = {
    categoryRepository: {
      get: async (id: string) =>
        ({ id, eventId: "e1" }) as unknown as Category,
    } as unknown as CategoryRepository,
    criterionRepository: {
      get: async (id: string) => opts.criteria[id] ?? null,
      listByEventCategory: async (eventId: string, categoryId: string) =>
        Object.values(opts.criteria).filter(
          (criterion) =>
            criterion.eventId === eventId &&
            criterion.categoryId === categoryId,
        ),
    } as unknown as CriterionRepository,
    registrationRepository: {
      get: async (id: string) =>
        registrations.find((r) => r.id === id) ?? null,
      listByEvent: async (eventId: string) =>
        registrations.filter(
          (registration) => registration.eventId === eventId,
        ),
    } as unknown as RegistrationRepository,
    participantGroupRepository: {
      findByExternalId: async (_e: string, ext: string) =>
        opts.groups[ext] ?? null,
    } as unknown as ParticipantGroupRepository,
    scoreRepository,
  };
  return { store, deps };
}

describe("ingestExternalScoresFn", () => {
  test("converts a percentage against the criterion max and writes one finished score", async () => {
    const { store, deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [reg("r1", null)],
      groups: {},
    });
    const result = await ingestExternalScoresFn(
      {
        eventId: "e1",
        systemSubject: "gitgate",
        source: "automatic",
        items: [{ criterionId: "auto", registrationId: "r1", percentage: 0.5 }],
      },
      deps,
    );
    expect(result.written).toBe(1);
    expect(store[0]).toMatchObject({
      registrationId: "r1",
      criterionId: "auto",
      jurySubject: "gitgate",
      value: 10, // 0.5 * 20
      isFinished: true,
      source: "automatic",
    });
  });

  test("fans a group score out to every member", async () => {
    const { store, deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [reg("r1", null), reg("r2", "g1"), reg("r3", "g1")],
      groups: {
        "team-x": { id: "g1", eventId: "e1", categoryId: "cat" } as unknown as ParticipantGroup,
      },
    });
    const result = await ingestExternalScoresFn(
      {
        eventId: "e1",
        systemSubject: "gitgate",
        source: "automatic",
        items: [
          {
            criterionId: "auto",
            participantGroupExternalId: "team-x",
            value: 15,
          },
        ],
      },
      deps,
    );
    expect(result.written).toBe(2);
    expect(store.map((s) => s.registrationId).sort()).toEqual(["r2", "r3"]);
    expect(store.every((s) => s.value === 15)).toBe(true);
  });

  test("is idempotent — re-ingesting overwrites rather than duplicating", async () => {
    const { store, deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [reg("r1", null)],
      groups: {},
    });
    const payload = {
      eventId: "e1",
      systemSubject: "gitgate",
      source: "automatic" as const,
      items: [{ criterionId: "auto", registrationId: "r1", value: 8 }],
    };
    await ingestExternalScoresFn(payload, deps);
    await ingestExternalScoresFn(
      {
        ...payload,
        items: [{ criterionId: "auto", registrationId: "r1", value: 12 }],
      },
      deps,
    );
    expect(store).toHaveLength(1);
    expect(store[0].value).toBe(12);
  });

  test("rejects a non-automatic criterion", async () => {
    const { deps } = makeDeps({
      criteria: { jc: JURY_CRIT },
      registrations: [reg("r1", null)],
      groups: {},
    });
    await expect(
      ingestExternalScoresFn(
        {
          eventId: "e1",
          systemSubject: "gitgate",
          source: "automatic",
          items: [{ criterionId: "jc", registrationId: "r1", value: 5 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(IngestValidationError);
  });

  test("rejects a direct score for work that has not been turned in", async () => {
    const { deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [reg("r1", null, null)],
      groups: {},
    });

    await expect(
      ingestExternalScoresFn(
        {
          eventId: "e1",
          systemSubject: "gitgate",
          source: "automatic",
          items: [{ criterionId: "auto", registrationId: "r1", value: 5 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(IngestValidationError);
  });

  test("skips group members whose work has not been turned in", async () => {
    const { store, deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [reg("r1", "g1"), reg("r2", "g1", null)],
      groups: {
        "team-x": { id: "g1", eventId: "e1", categoryId: "cat" } as unknown as ParticipantGroup,
      },
    });

    const result = await ingestExternalScoresFn(
      {
        eventId: "e1",
        systemSubject: "gitgate",
        source: "automatic",
        items: [
          {
            criterionId: "auto",
            participantGroupExternalId: "team-x",
            value: 5,
          },
        ],
      },
      deps,
    );

    expect(result.written).toBe(1);
    expect(store.map((score) => score.registrationId)).toEqual(["r1"]);
  });

  test("rejects an unknown participant group", async () => {
    const { deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [],
      groups: {},
    });
    await expect(
      ingestExternalScoresFn(
        {
          eventId: "e1",
          systemSubject: "gitgate",
          source: "automatic",
          items: [
            {
              criterionId: "auto",
              participantGroupExternalId: "nope",
              value: 5,
            },
          ],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(IngestValidationError);
  });
});

describe("importAutomaticScoresFn", () => {
  test("upserts matched event registrations and returns every unmatched CSV id", async () => {
    const valid = { ...reg("494424", null), id: "r1" } as Registration;
    const notTurnedIn = {
      ...reg("481224", null, null),
      id: "r2",
    } as Registration;
    const wrongCategory = {
      ...reg("491524", null),
      id: "r3",
      categoryId: "other",
    } as Registration;
    const sameCodeOtherEvent = {
      ...reg("494424", null),
      id: "r4",
      eventId: "e2",
    } as Registration;
    const { store, deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [valid, notTurnedIn, wrongCategory, sameCodeOtherEvent],
      groups: {},
    });

    await ingestExternalScoresFn(
      {
        eventId: "e1",
        systemSubject: "legacy-importer",
        source: "automatic",
        items: [{ criterionId: "auto", registrationId: "r1", value: 19 }],
      },
      deps,
    );

    const result = await importAutomaticScoresFn(
      {
        eventId: "e1",
        categoryId: "cat",
        criterionName: "Moodle",
        rows: [
          { id: "494424", score: 12 },
          { id: "481224", score: 10 },
          { id: "491524", score: 8 },
          { id: "missing", score: 6 },
        ],
      },
      deps,
    );

    expect(result).toEqual({
      written: 1,
      unmatchedIds: ["481224", "491524", "missing"],
    });
    expect(store).toHaveLength(1);
    expect(store[0]).toMatchObject({
      registrationId: "r1",
      criterionId: "auto",
      jurySubject: "csv-import",
      value: 12,
      isFinished: true,
      source: "automatic",
    });

    await importAutomaticScoresFn(
      {
        eventId: "e1",
        categoryId: "cat",
        criterionName: "Moodle",
        rows: [{ id: "494424", score: 18 }],
      },
      deps,
    );
    expect(store).toHaveLength(1);
    expect(store[0].value).toBe(18);
  });

  test("rejects a score above the selected criterion maximum", async () => {
    const { deps } = makeDeps({
      criteria: { auto: AUTO },
      registrations: [reg("494424", null)],
      groups: {},
    });

    await expect(
      importAutomaticScoresFn(
        {
          eventId: "e1",
          categoryId: "cat",
          criterionName: "Moodle",
          rows: [{ id: "494424", score: 21 }],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(IngestValidationError);
  });
});
