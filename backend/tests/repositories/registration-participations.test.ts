import { describe, expect, test } from "bun:test";
import {
  mainParticipation,
  toRegistrationResponse,
  type DatabaseService,
  type QueryConstraint,
} from "../../src/core";
import { getRegistrationRepository } from "../../src/repositories/registration-repository";

type Row = Record<string, unknown>;

/** In-memory tables with just the operations the repository uses. */
function fakeDb() {
  const tables: Record<string, Row[]> = { registrations: [], participations: [] };
  const queries: string[] = [];
  let seq = 0;
  const matches = (row: Row, constraints: QueryConstraint[] = []) =>
    constraints.every((c) =>
      c.operator === "in"
        ? (c.value as unknown[]).includes(row[c.field])
        : row[c.field] === c.value,
    );
  const db: DatabaseService = {
    async get<T>(table: string, id: string) {
      return (tables[table]!.find((r) => r.id === id) ?? null) as T | null;
    },
    async findOne<T>(table: string, constraints: QueryConstraint[]) {
      return (tables[table]!.find((r) => matches(r, constraints)) ?? null) as T | null;
    },
    async getAll<T>(
      table: string,
      options?: { constraints?: QueryConstraint[]; columns?: string[] },
    ) {
      queries.push(table);
      return tables[table]!.filter((r) =>
        matches(r, options?.constraints),
      ) as T[];
    },
    async create<T>(table: string, data: Row) {
      const now = new Date(2026, 0, 1, 0, 0, seq);
      // Column defaults of `participations`.
      const defaults =
        table === "participations"
          ? {
              categoryId: null,
              subcategoryId: null,
              participantGroupId: null,
              categoryLabelId: null,
              turnedInAt: null,
              turnedInBySubject: null,
              certificateStatus: "not_written",
            }
          : {};
      const row = {
        id: `id-${(seq += 1)}`,
        createdAt: now,
        updatedAt: now,
        ...defaults,
        ...data,
      };
      tables[table]!.push(row);
      return row as T;
    },
    async update<T>(table: string, id: string, data: Row) {
      const row = tables[table]!.find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, data);
      return row as T;
    },
    async transaction<T>(work: (tx: DatabaseService) => Promise<T>) {
      return work(db);
    },
  } as unknown as DatabaseService;
  return { db, tables, queries };
}

const registrationInput = {
  participationRole: "student" as const,
  logtoSubject: "s1",
  eventId: "e1",
  code: "10001",
  grade: 9,
  mainParticipation: { categoryId: "c1", subcategoryId: "sc1" },
};

describe("registration repository with participations", () => {
  test("create writes the registration and its main participation", async () => {
    const { db, tables } = fakeDb();
    const created = await getRegistrationRepository(db).create(
      registrationInput as never,
    );
    expect(tables.registrations).toHaveLength(1);
    expect(tables.participations).toHaveLength(1);
    // The moved fields never reach the registrations table.
    expect(tables.registrations[0]).not.toHaveProperty("categoryId");
    expect(created.participations).toHaveLength(1);
    expect(mainParticipation(created)).toMatchObject({
      registrationId: created.id,
      isMain: true,
      categoryId: "c1",
      subcategoryId: "sc1",
      participantGroupId: null,
    });
  });

  test("create writes the main participation's label, and the wire shape carries it", async () => {
    const created = await getRegistrationRepository(fakeDb().db).create({
      ...registrationInput,
      mainParticipation: { ...registrationInput.mainParticipation, categoryLabelId: "l1" },
    } as never);
    expect(mainParticipation(created).categoryLabelId).toBe("l1");
    expect(toRegistrationResponse(created).categoryLabelId).toBe("l1");
    const without = await getRegistrationRepository(fakeDb().db).create(
      registrationInput as never,
    );
    expect(mainParticipation(without).categoryLabelId).toBeNull();
  });

  test("reads return the main participation first, loaded in one query", async () => {
    const { db, tables, queries } = fakeDb();
    const repository = getRegistrationRepository(db);
    const a = await repository.create(registrationInput as never);
    const b = await repository.create({ ...registrationInput, code: "2", logtoSubject: "s2" } as never);
    // An additional participation created before the main one is still second.
    tables.participations.unshift({
      id: "extra",
      registrationId: a.id,
      isMain: false,
      categoryId: "c2",
      createdAt: new Date(2000, 0, 1),
      updatedAt: new Date(2000, 0, 1),
    });
    tables.registrations.forEach((r) => (r.eventId = "e1"));
    queries.length = 0;

    const list = await repository.listByEvent("e1");

    expect(queries.filter((t) => t === "participations")).toHaveLength(1);
    const loaded = list.find((r) => r.id === a.id)!;
    expect(loaded.participations.map((p) => p.isMain)).toEqual([true, false]);
    expect(list.find((r) => r.id === b.id)!.participations).toHaveLength(1);
  });

  test("a read that names columns stays light", async () => {
    const { db, queries } = fakeDb();
    const repository = getRegistrationRepository(db);
    await repository.create(registrationInput as never);
    queries.length = 0;
    expect(await repository.countConfirmedByEvent("e1")).toBe(0);
    expect(queries).not.toContain("participations");
  });

  test("moved fields cannot be filtered on or written through the registration", async () => {
    const repository = getRegistrationRepository(fakeDb().db);
    await expect(
      repository.getAll({
        constraints: [{ field: "categoryId", operator: "eq", value: "c1" }],
      }),
    ).rejects.toThrow("participation field");
    await expect(
      repository.update("x", { turnedInAt: new Date() } as never),
    ).rejects.toThrow("participation field");
  });

  test("the wire shape is flat and has the main participation's fields", async () => {
    const created = await getRegistrationRepository(fakeDb().db).create(
      registrationInput as never,
    );
    const wire = toRegistrationResponse(created);
    expect(wire).not.toHaveProperty("participations");
    expect(wire).toMatchObject({
      categoryId: "c1",
      subcategoryId: "sc1",
      participantGroupId: null,
      turnedInAt: null,
    });
    // The certificate is per participation only, never on the registration.
    expect(wire).not.toHaveProperty("certificateWritten");
    expect(wire).not.toHaveProperty("certificateStatus");
  });
});
