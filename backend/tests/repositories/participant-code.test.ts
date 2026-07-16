import { describe, expect, test } from "bun:test";
import {
  UniqueConstraintError,
  type DatabaseService,
  type QueryConstraint,
} from "../../src/core";
import { getParticipantRepository } from "../../src/repositories/participant-repository";

/**
 * A DatabaseService for exercising `ensureCode`. `findOne` answers the
 * by-subject read from a scripted queue (successive reads can differ, to model
 * a concurrent writer) and always reports candidate codes as free; `update`
 * fails a scripted number of times before succeeding.
 */
function fakeDb(opts: {
  subjectRows: (Record<string, unknown> | null)[];
  updateFailTimes?: number;
}): { db: DatabaseService; updateCalls: () => number } {
  let subjectRead = 0;
  let updates = 0;
  const db = {
    async findOne<T>(
      _table: string,
      constraints: QueryConstraint[],
    ): Promise<T | null> {
      const bySubject = constraints.some((c) => c.field === "logtoSubject");
      if (bySubject) {
        const row =
          opts.subjectRows[Math.min(subjectRead, opts.subjectRows.length - 1)];
        subjectRead += 1;
        return row as T | null;
      }
      return null; // isCodeTaken: candidate is free
    },
    async update<T>(
      _table: string,
      id: string,
      data: Record<string, unknown>,
    ): Promise<T> {
      updates += 1;
      if (opts.updateFailTimes && updates <= opts.updateFailTimes) {
        throw new UniqueConstraintError("participants_code_unique");
      }
      return { logtoSubject: id, ...data } as T;
    },
  } as unknown as DatabaseService;
  return { db, updateCalls: () => updates };
}

describe("participantRepository.ensureCode", () => {
  test("returns the existing code without writing", async () => {
    const { db, updateCalls } = fakeDb({
      subjectRows: [{ logtoSubject: "u1", code: "54321" }],
    });
    const repo = getParticipantRepository(db);

    expect(await repo.ensureCode("u1")).toBe("54321");
    expect(updateCalls()).toBe(0);
  });

  test("allocates a 5-digit code when the participant has none", async () => {
    const { db, updateCalls } = fakeDb({
      subjectRows: [{ logtoSubject: "u1", code: null }],
    });
    const repo = getParticipantRepository(db);

    const code = await repo.ensureCode("u1");
    expect(code).toMatch(/^\d{5}$/);
    expect(updateCalls()).toBe(1);
  });

  test("retries with a fresh code on a global uniqueness collision", async () => {
    const { db, updateCalls } = fakeDb({
      subjectRows: [{ logtoSubject: "u1", code: null }], // still null on re-read
      updateFailTimes: 1,
    });
    const repo = getParticipantRepository(db);

    const code = await repo.ensureCode("u1");
    expect(code).toMatch(/^\d{5}$/);
    expect(updateCalls()).toBe(2); // first claim lost the race, retried once
  });

  test("reuses the code a concurrent registration set for the same participant", async () => {
    const { db, updateCalls } = fakeDb({
      // first read: no code; after the failed claim, a concurrent tx has set it
      subjectRows: [
        { logtoSubject: "u1", code: null },
        { logtoSubject: "u1", code: "77777" },
      ],
      updateFailTimes: 1,
    });
    const repo = getParticipantRepository(db);

    expect(await repo.ensureCode("u1")).toBe("77777");
    expect(updateCalls()).toBe(1); // did not draw again — reused the winner
  });

  test("throws if the participant row is missing", async () => {
    const { db } = fakeDb({ subjectRows: [null] });
    const repo = getParticipantRepository(db);

    await expect(repo.ensureCode("ghost")).rejects.toThrow(
      /not provisioned/,
    );
  });
});
