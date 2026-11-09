import { expect, test } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";
import { createDatabaseService } from "../../src/infrastructure/db/database-service";
import { updateRegistrationFn } from "../../src/app/registration/updateRegistrationFn";
import { registration } from "../accommodation/fakes";
import type {
  RegistrationRepository,
  TransportOptionGroupRepository,
} from "../../src/core";

test("historical prefix compiles to parameterized SQL LIKE inside the event boundary", async () => {
  let where: unknown;
  const query = {
    from: () => query,
    $dynamic: () => query,
    where: (value: unknown) => {
      where = value;
      return [];
    },
  };
  const db = createDatabaseService({ select: () => query } as never);
  await db.getAll("registrations", {
    constraints: [
      { field: "eventId", operator: "eq", value: "event-1" },
      { field: "cancellationReason", operator: "like", value: "Заменен от %" },
    ],
  });
  const sql = new PgDialect().sqlToQuery(where as never);
  expect(sql.sql).toContain('"registrations"."cancellation_reason" like $2');
  expect(sql.params).toEqual(["event-1", "Заменен от %"]);
});

test("serialization failure retries admin status check against newly cancelled source", async () => {
  let live = registration({ id: "source" });
  let attempts = 0;
  let pending: typeof live | null = null;
  let committed = false;
  // Driver double injects a serialization failure at commit, after a concurrent
  // cancellation. Exercise the production database adapter's retry loop.
  const driver = {
    async transaction(
      work: (tx: unknown) => Promise<unknown>,
      options: unknown,
    ) {
      expect(options).toEqual({ isolationLevel: "serializable" });
      attempts++;
      pending = null;
      const result = await work({});
      if (attempts === 1) {
        live = {
          ...live,
          status: "cancelled_by_admin",
          cancellationReason: "Заменен от Иван (12345)",
        };
        pending = null;
        throw Object.assign(new Error("concurrent cancellation"), {
          code: "40001",
        });
      }
      if (pending) live = pending;
      committed = true;
      return result;
    },
  };
  const deps = {
    registrationRepository: {
      get: async () => structuredClone(live),
      update: async (_id: string, changes: object) => {
        pending = { ...live, ...changes };
        return pending;
      },
    } as unknown as RegistrationRepository,
    transportOptionGroupRepository: {
      listByEvent: async () => [],
    } as unknown as TransportOptionGroupRepository,
    participationRepository: {} as never,
    categoryRepository: {} as never,
    categoryLabelRepository: {} as never,
    criterionRepository: {} as never,
    scoreRepository: {} as never,
    busAssignmentRepository: {} as never,
    roomAssignmentRepository: {} as never,
  };
  const db = createDatabaseService(driver as never);
  await expect(
    db.transaction(
      () =>
        updateRegistrationFn(
          { id: "source", input: { tshirtSize: "xl" } },
          deps,
        ),
      { isolationLevel: "serializable" },
    ),
  ).rejects.toMatchObject({ status: 409 });
  expect(attempts).toBe(2);
  expect(committed).toBe(false);
  expect(live).toMatchObject({ status: "cancelled_by_admin" });
});
