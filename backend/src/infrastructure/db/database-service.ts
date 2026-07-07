import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  lt,
  lte,
  ne,
  type Column,
  type SQL,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type {
  DatabaseService,
  QueryConstraint,
  QueryOptions,
} from "../../core";
import type { Database } from "./client";
import * as schema from "./schema";

// Logical table name -> Drizzle table. The generic DatabaseService is the only
// place that knows about concrete tables; repositories address them by name.
const TABLES: Record<string, PgTable> = {
  event_types: schema.eventTypes,
  events: schema.events,
  categories: schema.categories,
  subcategories: schema.subcategories,
  registrations: schema.registrations,
  participants: schema.participants,
  schools: schema.schools,
  school_types: schema.schoolTypes,
  scores: schema.scores,
  phases: schema.phases,
  criteria: schema.criteria,
  event_scoring_configs: schema.eventScoringConfigs,
  jury_assignments: schema.juryAssignments,
  participant_groups: schema.participantGroups,
};

function resolveTable(table: string): PgTable {
  const resolved = TABLES[table];
  if (!resolved) {
    throw new Error(`Unknown table: ${table}`);
  }
  return resolved;
}

function columnOf(table: PgTable, field: string): Column {
  const columns = getTableColumns(table) as Record<string, Column>;
  const column = columns[field];
  if (!column) {
    throw new Error(`Unknown field "${field}"`);
  }
  return column;
}

function primaryKeyColumn(table: PgTable): Column {
  const columns = getTableColumns(table) as Record<string, Column>;
  const pk = Object.values(columns).find((column) => column.primary);
  if (!pk) {
    throw new Error("Table has no single-column primary key");
  }
  return pk;
}

function toCondition(table: PgTable, constraint: QueryConstraint): SQL {
  const column = columnOf(table, constraint.field);
  const { operator, value } = constraint;
  switch (operator) {
    case "eq":
      return eq(column, value);
    case "ne":
      return ne(column, value);
    case "lt":
      return lt(column, value);
    case "lte":
      return lte(column, value);
    case "gt":
      return gt(column, value);
    case "gte":
      return gte(column, value);
    case "in":
      return inArray(column, value as unknown[]);
  }
}

function buildWhere(
  table: PgTable,
  constraints: QueryConstraint[] | undefined,
): SQL | undefined {
  if (!constraints || constraints.length === 0) {
    return undefined;
  }
  return and(...constraints.map((c) => toCondition(table, c)));
}

/** Strip undefined values so column defaults apply on insert/update. */
function clean(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  );
}

/**
 * Postgres/Drizzle-backed implementation of the generic {@link DatabaseService}
 * port. All Drizzle usage is contained here; nothing above the infrastructure
 * layer sees the driver.
 */
export function createDatabaseService(db: Database): DatabaseService {
  async function getAll<T>(table: string, options?: QueryOptions): Promise<T[]> {
    const t = resolveTable(table);
    let query = db.select().from(t).$dynamic();

    const where = buildWhere(t, options?.constraints);
    if (where) {
      query = query.where(where);
    }
    if (options?.orderBy) {
      const column = columnOf(t, options.orderBy.field);
      query = query.orderBy(
        options.orderBy.direction === "desc" ? desc(column) : asc(column),
      );
    }
    if (options?.pagination?.limit !== undefined) {
      query = query.limit(options.pagination.limit);
    }
    if (options?.pagination?.offset !== undefined) {
      query = query.offset(options.pagination.offset);
    }

    return (await query) as T[];
  }

  return {
    async get<T>(table: string, id: string): Promise<T | null> {
      const t = resolveTable(table);
      const [row] = await db
        .select()
        .from(t)
        .where(eq(primaryKeyColumn(t), id))
        .limit(1);
      return (row ?? null) as T | null;
    },

    async findOne<T>(
      table: string,
      constraints: QueryConstraint[],
    ): Promise<T | null> {
      const [row] = await getAll<T>(table, {
        constraints,
        pagination: { limit: 1 },
      });
      return row ?? null;
    },

    getAll,

    async create<T>(
      table: string,
      data: Record<string, unknown>,
    ): Promise<T> {
      const t = resolveTable(table);
      const [row] = await db
        .insert(t)
        .values(clean(data) as never)
        .returning();
      return row as T;
    },

    async update<T>(
      table: string,
      id: string,
      data: Record<string, unknown>,
    ): Promise<T | null> {
      const t = resolveTable(table);
      const columns = getTableColumns(t) as Record<string, Column>;
      const payload =
        "updatedAt" in columns
          ? { ...clean(data), updatedAt: new Date() }
          : clean(data);
      const [row] = await db
        .update(t)
        .set(payload as never)
        .where(eq(primaryKeyColumn(t), id))
        .returning();
      return (row ?? null) as T | null;
    },

    async upsert<T>(
      table: string,
      data: Record<string, unknown>,
      conflictTarget: string[],
    ): Promise<T | null> {
      const t = resolveTable(table);
      const target = conflictTarget.map((field) => columnOf(t, field));
      const [row] = await db
        .insert(t)
        .values(clean(data) as never)
        .onConflictDoNothing({ target: target as never })
        .returning();
      return (row ?? null) as T | null;
    },

    async delete(table: string, id: string): Promise<void> {
      const t = resolveTable(table);
      await db.delete(t).where(eq(primaryKeyColumn(t), id));
    },
  };
}
