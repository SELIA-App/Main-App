import { describe, expect, test } from "bun:test";
import {
  ImportHasErrorsError,
  importAutomaticScoresFn,
} from "../../src/app/scoring/importAutomaticScoresFn";
import { IngestValidationError } from "../../src/app/scoring/ingestExternalScoresFn";
import type { Category, Criterion, Registration, Score } from "../../src/core";
import {
  additionalParticipationOf,
  withMainParticipation,
} from "../support/participations";

const TURNED_IN = new Date("2026-11-14T08:00:00Z");

const CATEGORIES: Category[] = [
  { id: "a", eventId: "e1", name: "Математика", isGroup: false },
  { id: "b", eventId: "e1", name: "Физика", isGroup: false },
  { id: "c", eventId: "e1", name: "Химия", isGroup: false },
  { id: "g", eventId: "e1", name: "Отбори", isGroup: true },
] as unknown as Category[];

const criterion = (
  id: string,
  categoryId: string,
  name: string,
  isAutomatic = true,
): Criterion =>
  ({
    id,
    eventId: "e1",
    categoryId,
    subcategoryId: null,
    phaseId: null,
    name,
    maxPoints: 20,
    isAutomatic,
    position: 0,
  }) as unknown as Criterion;

const CRITERIA = [
  criterion("ta", "a", "Тест"),
  criterion("tb", "b", "Тест"),
  criterion("tb2", "b", "Задачи"),
  criterion("tc", "c", "Тест"),
  criterion("jc", "c", "Жури", false),
  criterion("tg", "g", "Тест"),
];

interface Part {
  categoryId: string;
  turnedIn?: boolean;
}

function person(
  code: string,
  main: Part,
  additional: Part[] = [],
  status = "confirmed",
): Registration {
  const id = `r${code}`;
  const registration = withMainParticipation({
    id,
    eventId: "e1",
    code,
    status,
    categoryId: main.categoryId,
    subcategoryId: null,
    participantGroupId: null,
    turnedInAt: main.turnedIn === false ? null : TURNED_IN,
  }) as unknown as Registration;
  additional.forEach((part, index) =>
    registration.participations.push(
      additionalParticipationOf(id, `${id}-add${index}`, part.categoryId, {
        turnedInAt: part.turnedIn === false ? null : TURNED_IN,
      }),
    ),
  );
  return registration;
}

function world(
  registrations: Registration[],
  opts: { notComing?: string[]; scores?: Score[] } = {},
) {
  const scores: Score[] = [...(opts.scores ?? [])];
  const deps = {
    categoryRepository: {
      get: async (id: string) => CATEGORIES.find((c) => c.id === id) ?? null,
    },
    criterionRepository: {
      listByEventCategory: async (_e: string | null, categoryId: string) =>
        CRITERIA.filter((c) => c.categoryId === categoryId),
    },
    registrationRepository: { listByEvent: async () => registrations },
    participantLogisticsRepository: {
      listByEvent: async () =>
        registrations.map((r) => ({
          registrationId: r.id,
          willAttend: !(opts.notComing ?? []).includes(r.code),
        })),
    },
    scoreRepository: {
      listByRegistrationIds: async (ids: string[]) =>
        scores.filter((s) => ids.includes(s.registrationId)),
      replaceAutomaticScore: async (input: Score) => {
        for (let i = scores.length - 1; i >= 0; i -= 1) {
          const s = scores[i]!;
          if (
            s.registrationId === input.registrationId &&
            s.criterionId === input.criterionId &&
            s.source !== "jury"
          ) {
            scores.splice(i, 1);
          }
        }
        scores.push(input);
        return input;
      },
    },
  };
  return { deps: deps as never, scores };
}

const pick = (...pairs: [string, string][]) =>
  pairs.map(([categoryId, criterionName]) => ({ categoryId, criterionName }));
const rows = (...pairs: [string, string][]) =>
  pairs.map(([code, points]) => ({ code, points }));

describe("importAutomaticScoresFn", () => {
  test("each row lands on the picked criterion of its participant's category", async () => {
    const { deps, scores } = world([
      person("101", { categoryId: "a" }),
      person("102", { categoryId: "b" }),
    ]);
    const result = await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: pick(["a", "Тест"], ["b", "Задачи"]),
        rows: rows(["101", "12,5"], ["102", " 7 "]),
        write: true,
      },
      deps,
    );
    expect(result.errors).toEqual([]);
    expect(result.written).toBe(2);
    expect(
      scores.map((s) => [s.registrationId, s.criterionId, s.value, s.jurySubject]),
    ).toEqual([
      ["r101", "ta", 12.5, "csv-import"],
      ["r102", "tb2", 7, "csv-import"],
    ]);
  });

  test("the check writes nothing and counts what would be replaced", async () => {
    const { deps, scores } = world(
      [person("101", { categoryId: "a" }), person("102", { categoryId: "a" })],
      {
        scores: [
          { registrationId: "r101", criterionId: "ta", source: "automatic", value: 3 },
          { registrationId: "r102", criterionId: "ta", source: "jury", value: 4 },
        ] as Score[],
      },
    );
    const check = await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: pick(["a", "Тест"]),
        rows: rows(["101", "10"], ["102", "11"]),
        write: false,
      },
      deps,
    );
    expect(check.categories).toEqual([
      {
        categoryId: "a",
        categoryName: "Математика",
        criterionName: "Тест",
        toWrite: 2,
        overwrites: 1,
      },
    ]);
    expect(scores).toHaveLength(2);
    expect("written" in check).toBe(false);
  });

  test("row errors are reported by line; duplicates by code, outside any category", async () => {
    const { deps } = world([person("101", { categoryId: "a" })]);
    const check = await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: pick(["a", "Тест"]),
        rows: rows(
          ["", "5"],
          ["102", "abc"],
          ["103", "-1"],
          ["104", "8,333"],
          ["101", "5"],
          ["101", "5"],
        ),
        write: false,
      },
      deps,
    );
    expect(check.errors).toEqual([
      { kind: "invalidRow", categoryId: null, categoryName: null, items: ["2", "3", "4"] },
      { kind: "tooManyDecimals", categoryId: null, categoryName: null, items: ["5"] },
      { kind: "duplicateCode", categoryId: null, categoryName: null, items: ["101"] },
    ]);
  });

  test("participant problems are errors under their category", async () => {
    const { deps } = world(
      [
        person("101", { categoryId: "a", turnedIn: false }),
        person("102", { categoryId: "a" }, [], "cancelled"),
        person("103", { categoryId: "a" }),
        person("104", { categoryId: "a" }),
        person("105", { categoryId: "a" }, [{ categoryId: "c" }]),
      ],
      { notComing: ["103"] },
    );
    const check = await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: pick(["a", "Тест"], ["c", "Тест"]),
        rows: rows(
          ["101", "1"],
          ["102", "1"],
          ["103", "1"],
          ["104", "21"],
          ["105", "1"],
          ["999", "1"],
        ),
        write: false,
      },
      deps,
    );
    const byKind = Object.fromEntries(
      check.errors.map((e) => [`${e.kind}:${e.categoryName ?? ""}`, e.items]),
    );
    expect(byKind).toEqual({
      "inactive:Математика": ["102"],
      "notComing:Математика": ["103"],
      "aboveMax:Математика": ["104"],
      "inSeveralCategories:Математика": ["105"],
      "inSeveralCategories:Химия": ["105"],
      "unknownCode:": ["999"],
    });
  });

  test("points can be inserted before the work is turned in", async () => {
    const { deps, scores } = world([
      person("101", { categoryId: "a", turnedIn: false }),
    ]);
    const result = await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: pick(["a", "Тест"]),
        rows: rows(["101", "9"]),
        write: true,
      },
      deps,
    );
    expect(result.errors).toEqual([]);
    expect(scores.map((s) => [s.registrationId, s.value])).toEqual([["r101", 9]]);
  });

  test("codes outside the picked categories and people left out are warnings", async () => {
    const { deps, scores } = world(
      [
        person("101", { categoryId: "a" }),
        person("102", { categoryId: "b" }),
        person("103", { categoryId: "a" }),
        person("104", { categoryId: "a", turnedIn: false }),
        person("105", { categoryId: "a" }),
        person("106", { categoryId: "a" }, [], "cancelled"),
      ],
      { notComing: ["105"] },
    );
    const result = await importAutomaticScoresFn(
      {
        eventId: "e1",
        criteria: pick(["a", "Тест"]),
        rows: rows(["101", "5"], ["102", "5"]),
        write: true,
      },
      deps,
    );
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      { kind: "notInPickedCategories", categoryId: null, categoryName: null, items: ["102"] },
      { kind: "missingFromFile", categoryId: "a", categoryName: "Математика", items: ["103", "104"] },
    ]);
    expect(scores.map((s) => s.registrationId)).toEqual(["r101"]);
  });

  test("an import with errors writes nothing", async () => {
    const { deps, scores } = world([person("101", { categoryId: "a" })]);
    await expect(
      importAutomaticScoresFn(
        {
          eventId: "e1",
          criteria: pick(["a", "Тест"]),
          rows: rows(["101", "5"], ["999", "5"]),
          write: true,
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ImportHasErrorsError);
    expect(scores).toHaveLength(0);
  });

  test("refuses a group category, two criteria of one category and a jury criterion", async () => {
    const { deps } = world([]);
    const attempt = (criteria: ReturnType<typeof pick>) =>
      importAutomaticScoresFn(
        { eventId: "e1", criteria, rows: rows(["101", "1"]), write: false },
        deps,
      );
    await expect(attempt(pick(["g", "Тест"]))).rejects.toBeInstanceOf(
      IngestValidationError,
    );
    await expect(
      attempt(pick(["b", "Тест"], ["b", "Задачи"])),
    ).rejects.toBeInstanceOf(IngestValidationError);
    await expect(attempt(pick(["c", "Жури"]))).rejects.toBeInstanceOf(
      IngestValidationError,
    );
  });
});
