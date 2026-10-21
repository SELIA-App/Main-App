import { describe, expect, test } from "bun:test";
import type { DatabaseService } from "../../src/core";
import { getScoreRepository } from "../../src/repositories/score-repository";

describe("scoreRepository.upsertScore", () => {
  test("delegates to a single atomic upsertMerge on the (registration, criterion, jury) key", async () => {
    const calls: {
      table: string;
      data: Record<string, unknown>;
      conflict: string[];
    }[] = [];

    const fakeDb = {
      async upsertMerge<T>(
        table: string,
        data: Record<string, unknown>,
        conflict: string[],
      ): Promise<T> {
        calls.push({ table, data, conflict });
        return { id: "s1", ...data } as T;
      },
    } as unknown as DatabaseService;

    const repo = getScoreRepository(fakeDb);
    const saved = await repo.upsertScore({
      registrationId: "r1",
      criterionId: "c1",
      jurySubject: "j1",
      value: 7.5,
      isFinished: true,
      source: "jury",
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].table).toBe("scores");
    expect(calls[0].conflict).toEqual([
      "registrationId",
      "criterionId",
      "jurySubject",
    ]);
    expect(saved).toMatchObject({ id: "s1", value: 7.5, isFinished: true });
  });

  test("replaceAutomaticScore removes prior external rows before upserting", async () => {
    const deleted: string[] = [];
    let upserted: Record<string, unknown> | undefined;
    const fakeDb = {
      async getAll() {
        return [{ id: "old-automatic" }, { id: "old-moodle" }];
      },
      async delete(_table: string, id: string) {
        deleted.push(id);
      },
      async upsertMerge<T>(
        _table: string,
        data: Record<string, unknown>,
      ): Promise<T> {
        upserted = data;
        return { id: "new", ...data } as T;
      },
    } as unknown as DatabaseService;

    const repo = getScoreRepository(fakeDb);
    await repo.replaceAutomaticScore({
      registrationId: "r1",
      criterionId: "c1",
      jurySubject: "csv-import",
      value: 6,
      isFinished: true,
      source: "automatic",
    });

    expect(deleted).toEqual(["old-automatic", "old-moodle"]);
    expect(upserted).toMatchObject({
      registrationId: "r1",
      criterionId: "c1",
      jurySubject: "csv-import",
      value: 6,
    });
  });
});
