import { describe, expect, test } from "bun:test";
import {
  UniqueConstraintError,
  type CreateRegistrationInput,
  type DatabaseService,
} from "../../src/core";
import { getRegistrationRepository } from "../../src/repositories/registration-repository";

const input = {
  eventId: "e1",
  logtoSubject: "u1",
  participationRole: "student",
} as unknown as CreateRegistrationInput;

/** A DatabaseService whose `create` fails a scripted number of times first. */
function fakeDbFailing(
  failWith: () => unknown,
  failTimes: number,
): { db: DatabaseService; createCalls: () => number } {
  let calls = 0;
  const db = {
    async findOne() {
      return null; // no code is ever reported as taken by the pre-check
    },
    async create<T>(_table: string, data: Record<string, unknown>): Promise<T> {
      calls += 1;
      if (calls <= failTimes) throw failWith();
      return { id: "r1", ...data } as T;
    },
  } as unknown as DatabaseService;
  return { db, createCalls: () => calls };
}

describe("registrationRepository.create — participant-code race", () => {
  test("retries with a fresh code on the (event, code) unique violation", async () => {
    const { db, createCalls } = fakeDbFailing(
      () => new UniqueConstraintError("registrations_event_code_unique"),
      1,
    );
    const repo = getRegistrationRepository(db);

    const created = await repo.create(input);

    expect(createCalls()).toBe(2); // first insert lost the race, retried once
    expect(created).toMatchObject({ id: "r1" });
    expect((created as { code?: string }).code).toBeDefined();
  });

  test("propagates a different unique violation (duplicate registration)", async () => {
    const { db } = fakeDbFailing(
      () => new UniqueConstraintError("registrations_event_subject_unique"),
      99,
    );
    const repo = getRegistrationRepository(db);

    let thrown: unknown;
    try {
      await repo.create(input);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(UniqueConstraintError);
    expect((thrown as UniqueConstraintError).constraint).toBe(
      "registrations_event_subject_unique",
    );
  });
});
