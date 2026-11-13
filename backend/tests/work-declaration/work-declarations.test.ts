import { describe, expect, test } from "bun:test";
import {
  createWorkDeclarationFn,
  createWorkDeclarationSignatureFn,
  deleteWorkDeclarationFn,
  deleteWorkDeclarationSignatureFn,
  listWorkDeclarationSignersFn,
  listWorkDeclarationsFn,
  statusOf,
  updateWorkDeclarationFn,
  updateWorkDeclarationSignatureFn,
  validUntilOf,
  WorkDeclarationAccountNotFoundError,
  WorkDeclarationArchivedError,
  WorkDeclarationInUseError,
  WorkDeclarationNameTakenError,
  WorkDeclarationNotFoundError,
  WorkDeclarationSignatureExistsError,
  WorkDeclarationSignatureNotFoundError,
  WorkDeclarationSignedInFutureError,
} from "../../src/app/work-declaration/workDeclarationFns";
import type {
  GenericRepository,
  QueryConstraint,
  QueryOptions,
  WorkDeclaration,
  WorkDeclarationSignature,
} from "../../src/core";

/** A table in memory, answering `eq` and `in` constraints. */
function memoryRepository<T extends { id: string; createdAt: Date; updatedAt: Date }>(): GenericRepository<T, object> & { rows: T[] } {
  const rows: T[] = [];
  let seq = 0;
  const matches = (row: T, constraints: QueryConstraint[] = []) =>
    constraints.every(({ field, operator, value }) => {
      const actual = (row as Record<string, unknown>)[field];
      return operator === "in" ? (value as unknown[]).includes(actual) : actual === value;
    });
  return {
    rows,
    get: async (id) => rows.find((row) => row.id === id) ?? null,
    findOne: async (constraints) => rows.find((row) => matches(row, constraints)) ?? null,
    getAll: async (options?: QueryOptions) =>
      rows.filter((row) => matches(row, options?.constraints)),
    create: async (data) => {
      seq += 1;
      const at = new Date(Date.UTC(2026, 0, 1, 0, 0, seq));
      const row = { id: `id-${seq}`, createdAt: at, updatedAt: at, ...data } as unknown as T;
      rows.push(row);
      return row;
    },
    update: async (id, data) => {
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, data);
      return row;
    },
    delete: async (id) => {
      const index = rows.findIndex((row) => row.id === id);
      if (index >= 0) rows.splice(index, 1);
    },
  };
}

function world(today = "2026-11-13") {
  const declarations = memoryRepository<WorkDeclaration>();
  const signatures = memoryRepository<WorkDeclarationSignature>();
  const known = new Set(["ana", "boris"]);
  return {
    declarations,
    signatures,
    dependencies: {
      workDeclarationRepository: declarations,
      workDeclarationSignatureRepository: signatures,
      clock: { now: () => new Date(`${today}T10:00:00Z`) },
      participantDirectory: {
        ensureAllIds: async () => {},
        findById: async (id: string) =>
          known.has(id)
            ? ({ id, name: id === "ana" ? "Ана" : "Борис", email: null, phone: null, username: null } as never)
            : null,
      },
    },
  };
}

const create = (
  dependencies: ReturnType<typeof world>["dependencies"],
  name: string,
  validityDays: number | null = null,
) => createWorkDeclarationFn({ name, description: "", validityDays }, dependencies);

const sign = async (
  dependencies: ReturnType<typeof world>["dependencies"],
  declarationId: string,
  subject: string,
  signedOn: string,
  declarationName?: string,
) =>
  createWorkDeclarationSignatureFn(
    {
      declarationId,
      // Its own name unless a test gives another.
      declarationName:
        declarationName ??
        (await dependencies.workDeclarationRepository.get(declarationId))?.name ??
        "unknown",
      subject,
      signedOn,
      actor: "admin",
    },
    dependencies,
  );

describe("validity", () => {
  test("a signature is valid through the last day of its term", () => {
    expect(validUntilOf("2026-01-01", 365)).toBe("2026-12-31");
    expect(validUntilOf("2026-01-01", 1)).toBe("2026-01-01");
    expect(validUntilOf("2026-01-01", null)).toBeNull();
  });

  test("expiring soon: 14 days or fewer left; expired: past its last day", () => {
    expect(statusOf(null, "2026-11-13")).toBe("valid");
    expect(statusOf("2026-11-28", "2026-11-13")).toBe("valid");
    expect(statusOf("2026-11-27", "2026-11-13")).toBe("expiring_soon");
    expect(statusOf("2026-11-13", "2026-11-13")).toBe("expiring_soon");
    expect(statusOf("2026-11-12", "2026-11-13")).toBe("expired");
  });
});

describe("work declarations", () => {
  test("a name is used once", async () => {
    const { dependencies } = world();
    const first = await create(dependencies, "Конфиденциалност");
    const second = await create(dependencies, "Лични данни");
    await expect(create(dependencies, "Конфиденциалност")).rejects.toThrow(
      WorkDeclarationNameTakenError,
    );
    await expect(
      updateWorkDeclarationFn(
        { id: second.id, body: { name: "Конфиденциалност" } },
        dependencies,
      ),
    ).rejects.toThrow(WorkDeclarationNameTakenError);
    // Keeping its own name is fine.
    await updateWorkDeclarationFn(
      { id: first.id, body: { name: "Конфиденциалност", validityDays: 30 } },
      dependencies,
    );
  });

  test("archiving and bringing back", async () => {
    const { dependencies } = world();
    const declaration = await create(dependencies, "Конфиденциалност");
    const archived = await updateWorkDeclarationFn(
      { id: declaration.id, body: { archived: true } },
      dependencies,
    );
    expect(archived.archivedAt).toBeInstanceOf(Date);
    await expect(sign(dependencies, declaration.id, "ana", "2026-11-01")).rejects.toThrow(
      WorkDeclarationArchivedError,
    );
    const back = await updateWorkDeclarationFn(
      { id: declaration.id, body: { archived: false } },
      dependencies,
    );
    expect(back.archivedAt).toBeNull();
  });

  test("only a declaration nobody signed can be deleted", async () => {
    const { dependencies, declarations } = world();
    const unused = await create(dependencies, "Неизползвана");
    const used = await create(dependencies, "Използвана");
    await sign(dependencies, used.id, "ana", "2026-11-01");
    await deleteWorkDeclarationFn({ id: unused.id }, dependencies);
    await expect(deleteWorkDeclarationFn({ id: used.id }, dependencies)).rejects.toThrow(
      WorkDeclarationInUseError,
    );
    await expect(deleteWorkDeclarationFn({ id: "nope" }, dependencies)).rejects.toThrow(
      WorkDeclarationNotFoundError,
    );
    expect(declarations.rows.map((d) => d.name)).toEqual(["Използвана"]);
  });

  test("counts people by their latest signature; archived last", async () => {
    const { dependencies } = world();
    const old = await create(dependencies, "Архивна");
    const month = await create(dependencies, "Месечна", 30);
    await sign(dependencies, month.id, "ana", "2026-08-01"); // history
    await sign(dependencies, month.id, "ana", "2026-11-01"); // valid until 30.11
    await sign(dependencies, month.id, "boris", "2026-10-20"); // until 18.11: soon
    await updateWorkDeclarationFn({ id: old.id, body: { archived: true } }, dependencies);

    const list = await listWorkDeclarationsFn(dependencies);
    expect(list.map((d) => [d.name, d.counts])).toEqual([
      ["Месечна", { valid: 1, expiringSoon: 1, expired: 0 }],
      ["Архивна", { valid: 0, expiringSoon: 0, expired: 0 }],
    ]);

    // A shorter term moves every signature already recorded.
    await updateWorkDeclarationFn({ id: month.id, body: { validityDays: 7 } }, dependencies);
    const [shorter] = await listWorkDeclarationsFn(dependencies);
    expect(shorter!.counts).toEqual({ valid: 0, expiringSoon: 0, expired: 2 });
  });
});

describe("signatures", () => {
  test("a date in the future, an unknown account, a wrong name and a repeated date are refused", async () => {
    const { dependencies } = world();
    const declaration = await create(dependencies, "Конфиденциалност");
    await expect(sign(dependencies, declaration.id, "ana", "2026-11-14")).rejects.toThrow(
      WorkDeclarationSignedInFutureError,
    );
    await expect(sign(dependencies, declaration.id, "ghost", "2026-11-13")).rejects.toThrow(
      WorkDeclarationAccountNotFoundError,
    );
    await expect(sign(dependencies, "nope", "ana", "2026-11-13")).rejects.toThrow(
      WorkDeclarationNotFoundError,
    );
    await expect(
      sign(dependencies, declaration.id, "ana", "2026-11-13", "Друга декларация"),
    ).rejects.toThrow(WorkDeclarationNotFoundError);
    await sign(dependencies, declaration.id, "ana", "2026-11-13");
    await expect(sign(dependencies, declaration.id, "ana", "2026-11-13")).rejects.toThrow(
      WorkDeclarationSignatureExistsError,
    );
    // Someone else, or another date, is fine.
    await sign(dependencies, declaration.id, "boris", "2026-11-13");
    await sign(dependencies, declaration.id, "ana", "2026-10-01");
  });

  test("correcting the date keeps the same rules", async () => {
    const { dependencies } = world();
    const declaration = await create(dependencies, "Конфиденциалност");
    const first = await sign(dependencies, declaration.id, "ana", "2026-10-01");
    await sign(dependencies, declaration.id, "ana", "2026-11-01");
    await expect(
      updateWorkDeclarationSignatureFn({ id: first.id, signedOn: "2026-11-01" }, dependencies),
    ).rejects.toThrow(WorkDeclarationSignatureExistsError);
    await expect(
      updateWorkDeclarationSignatureFn({ id: first.id, signedOn: "2027-01-01" }, dependencies),
    ).rejects.toThrow(WorkDeclarationSignedInFutureError);
    const moved = await updateWorkDeclarationSignatureFn(
      { id: first.id, signedOn: "2026-09-15" },
      dependencies,
    );
    expect(moved.signedOn).toBe("2026-09-15");
    await deleteWorkDeclarationSignatureFn({ id: first.id }, dependencies);
    await expect(
      deleteWorkDeclarationSignatureFn({ id: first.id }, dependencies),
    ).rejects.toThrow(WorkDeclarationSignatureNotFoundError);
  });

  test("signers: by name, every signing newest first, the latest current", async () => {
    const { dependencies } = world();
    const year = await create(dependencies, "Годишна", 365);
    const old = await create(dependencies, "Архивна");
    await sign(dependencies, year.id, "boris", "2026-11-01");
    await sign(dependencies, year.id, "ana", "2024-03-01");
    await sign(dependencies, year.id, "ana", "2025-03-01");
    await sign(dependencies, old.id, "ana", "2026-01-01");
    await updateWorkDeclarationFn({ id: old.id, body: { archived: true } }, dependencies);

    const signers = await listWorkDeclarationSignersFn(dependencies);
    expect(signers.map((s) => s.name)).toEqual(["Ана", "Борис"]);
    const ana = signers[0]!;
    expect(
      ana.signatures.map((s) => [s.declarationId, s.signedOn, s.validUntil, s.status, s.current, s.active]),
    ).toEqual([
      [old.id, "2026-01-01", null, "valid", true, false],
      [year.id, "2025-03-01", "2026-02-28", "expired", true, false],
      [year.id, "2024-03-01", "2025-02-28", "expired", false, false],
    ]);
    expect(signers[1]!.signatures[0]).toMatchObject({ status: "valid", current: true, active: true });
  });
});
