import { describe, expect, test } from "bun:test";
import { createUnitOfWork } from "../../src/bootstrap/create-unit-of-work";
import type {
  DatabaseService,
  RepositoryHost,
  TransactionOptions,
} from "../../src/core";

/**
 * A RepositoryHost whose every getter tags the repo with its name + the exact
 * DatabaseService it was built from, so we can assert the scope is transaction-
 * bound and complete.
 */
function taggingHost(): RepositoryHost {
  const make = (name: string) => (db: DatabaseService) => ({ name, db });
  return new Proxy({} as RepositoryHost, {
    get: (_t, prop: string) => make(prop),
  });
}

describe("createUnitOfWork", () => {
  test("runs work with a scope bound to the transaction db and returns its result", async () => {
    const txDb = { marker: "tx" } as unknown as DatabaseService;
    let received: TransactionOptions | undefined;

    const databaseService = {
      async transaction<T>(
        work: (tx: DatabaseService) => Promise<T>,
        options?: TransactionOptions,
      ): Promise<T> {
        received = options;
        return work(txDb);
      },
    } as unknown as DatabaseService;

    const uow = createUnitOfWork(databaseService, taggingHost());

    const result = await uow.run(
      async (scope) => {
        // Every repository in the scope was built from the transaction db.
        expect((scope.eventRepository as unknown as { db: unknown }).db).toBe(
          txDb,
        );
        expect(
          (scope.scoreRepository as unknown as { name: string }).name,
        ).toBe("getScoreRepository");
        return "done";
      },
      { isolationLevel: "serializable" },
    );

    expect(result).toBe("done");
    expect(received).toEqual({ isolationLevel: "serializable" });
  });
});
