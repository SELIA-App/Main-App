import { describe, expect, test } from "bun:test";
import { getProtocolWarningsFn } from "../../src/app/export/protocols/protocolWarnings";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type { ProtocolDataDependencies } from "../../src/app/export/protocols/loadProtocolData";
import { EVENT_ID, makeWorld, type WorldOptions } from "./protocol-world";

// The real dependencies satisfy what the protocols read (checked by tsc).
export const _serverDependenciesFit = (d: ServerDependencies): ProtocolDataDependencies => d;

const crit = [{ id: "c1", name: "Идея" }];
const p = (id: string, extra: object = {}) => ({ id, given: id, family: "Тест", categoryId: "cat", ...extra });

const warnings = (opts: WorldOptions) => getProtocolWarningsFn({ eventId: EVENT_ID }, makeWorld(opts));

describe("protocol warnings", () => {
  test("counts pending results and unfinished drafts, and flags a Top-N phase without a current phase", async () => {
    const [w] = await warnings({
      registrations: [p("r1"), p("r2"), p("r3", { turnedIn: false })],
      criteria: crit,
      maxExaminers: 2,
      phases: [{ id: "ph", order: 1, topNOnly: true }],
      topN: 5,
      scores: [
        { r: "r1", c: "c1", juror: "ja", value: 8 },
        { r: "r1", c: "c1", juror: "jb", value: 8 },
        { r: "r2", c: "c1", juror: "ja", value: 8 },
        { r: "r2", c: "c1", juror: "jb", value: 8, finished: false },
      ],
    });
    expect(w).toMatchObject({
      categoryId: "cat",
      subcategoryId: null,
      participantCount: 3,
      pendingCount: 1,
      unfinishedDraftCount: 1,
      noCurrentPhaseWithTopN: true,
    });
  });

  test("drafts of the same participants in another category are not counted", async () => {
    const [w] = await warnings({
      categories: [{ id: "cat", name: "Програмиране" }],
      registrations: [p("r1")],
      criteria: [...crit, { id: "x1", name: "Сюжет", categoryId: "other" }],
      maxExaminers: 1,
      scores: [
        { r: "r1", c: "c1", juror: "ja", value: 8 },
        // r1 is also in another category, with a draft there.
        { r: "r1", c: "x1", juror: "jx", value: 5, finished: false },
      ],
    });
    expect(w).toMatchObject({ categoryId: "cat", unfinishedDraftCount: 0 });
  });

  test("a category with age groups gives one entry per age group; empty ones have no participants", async () => {
    const list = await warnings({
      registrations: [p("r1", { subcategoryId: "s1" })],
      subcategories: [
        { id: "s1", categoryId: "cat", name: "8–9 клас" },
        { id: "s2", categoryId: "cat", name: "10–12 клас" },
      ],
      criteria: crit,
      scores: [],
    });
    expect(list.map((w) => [w.subcategoryName, w.participantCount, w.noCurrentPhaseWithTopN])).toEqual([
      ["8–9 клас", 1, false],
      ["10–12 клас", 0, false],
    ]);
  });
});
