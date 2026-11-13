import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  like,
  isNull,
  isNotNull,
  lt,
  lte,
  ne,
  or,
  type Column,
  type SQL,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  UniqueConstraintError,
  type DatabaseService,
  type QueryConstraint,
  type QueryOptions,
  type TransactionOptions,
} from "../../core";
import type { Database } from "./client";
import * as schema from "./schema";

/**
 * A transaction handle, derived from the driver so it can never drift from it.
 * The generic {@link DatabaseService} is built over either the pool or a tx.
 */
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Executor = Database | Transaction;

/** How many times a serializable unit of work is retried on a serialization failure. */
const SERIALIZABLE_MAX_ATTEMPTS = 3;

/**
 * The driver's error behind a failed query: drizzle wraps it, keeping it as
 * `cause`; a failure at COMMIT comes from postgres.js unwrapped.
 */
function driverError(error: unknown): { code?: unknown; constraint_name?: unknown } | undefined {
  if (!error || typeof error !== "object") return undefined;
  const direct = error as { code?: unknown; cause?: unknown };
  if (typeof direct.code === "string") return direct;
  return direct.cause && typeof direct.cause === "object"
    ? (direct.cause as { code?: unknown; constraint_name?: unknown })
    : undefined;
}

/** A Postgres error's SQLSTATE code, without coupling to a driver type. */
function pgErrorCode(error: unknown): string | undefined {
  const code = driverError(error)?.code;
  return typeof code === "string" ? code : undefined;
}

/** 40001 = serialization_failure, 40P01 = deadlock_detected — both retryable. */
export function isSerializationFailure(error: unknown): boolean {
  const code = pgErrorCode(error);
  return code === "40001" || code === "40P01";
}

/**
 * Translate a Postgres unique-violation (23505) into a framework-agnostic
 * {@link UniqueConstraintError} so inner layers can react without knowing pg
 * codes. Any other error passes through unchanged.
 */
export function translateWriteError(error: unknown): unknown {
  if (pgErrorCode(error) === "23505") {
    const constraint = driverError(error)?.constraint_name;
    return new UniqueConstraintError(
      typeof constraint === "string" ? constraint : undefined,
    );
  }
  return error;
}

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
  scores: schema.scores,
  phases: schema.phases,
  criteria: schema.criteria,
  event_scoring_configs: schema.eventScoringConfigs,
  jury_assignments: schema.juryAssignments,
  participant_groups: schema.participantGroups,
  participations: schema.participations,
  category_labels: schema.categoryLabels,
  // Accommodation & logistics
  hotels: schema.hotels,
  event_hotels: schema.eventHotels,
  rooms: schema.rooms,
  travel_groups: schema.travelGroups,
  travel_group_overrides: schema.travelGroupOverrides,
  placement_runs: schema.placementRuns,
  group_placements: schema.groupPlacements,
  room_assignments: schema.roomAssignments,
  buses: schema.buses,
  bus_assignments: schema.busAssignments,
  transport_option_groups: schema.transportOptionGroups,
  participant_logistics: schema.participantLogistics,
  participant_payments: schema.participantPayments,
  audit_log: schema.auditLog,
  schedules: schema.schedules,
  schedule_locations: schema.scheduleLocations,
  schedule_entries: schema.scheduleEntries,
  schedule_entry_owners: schema.scheduleEntryOwners,
  schedule_entry_changes: schema.scheduleEntryChanges,
  event_team_members: schema.eventTeamMembers,
  work_declarations: schema.workDeclarations,
  work_declaration_signatures: schema.workDeclarationSignatures,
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
      return value === null ? isNull(column) : eq(column, value);
    case "ne":
      return value === null ? isNotNull(column) : ne(column, value);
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
    case "like":
      return like(column, value as string);
  }
}

function buildWhere(
  table: PgTable,
  constraints: QueryConstraint[] | undefined,
  anyOf?: QueryConstraint[][],
): SQL | undefined {
  const conditions = (constraints ?? []).map((c) => toCondition(table, c));
  if (anyOf && anyOf.length > 0) {
    const alternatives = anyOf.map((group) =>
      and(...group.map((c) => toCondition(table, c))),
    );
    conditions.push(or(...alternatives) as SQL);
  }
  if (conditions.length === 0) {
    return undefined;
  }
  return and(...conditions);
}

/**
 * Strip undefined values so column defaults apply on insert/update, and coerce
 * string values to Date instances for timestamp/date columns (e.g. when restoring
 * from JSON/JSONB where dates are serialized as ISO strings and Drizzle requires Date).
 */
function clean(
  table: PgTable,
  data: Record<string, unknown>,
): Record<string, unknown> {
  const columns = getTableColumns(table) as Record<string, Column>;
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = columns[key];
    if (col && col.dataType === "date" && typeof value === "string") {
      result[key] = new Date(value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Postgres/Drizzle-backed implementation of the generic {@link DatabaseService}
 * port. All Drizzle usage is contained here; nothing above the infrastructure
 * layer sees the driver.
 */
export function createDatabaseService(db: Executor): DatabaseService {
  async function getAll<T>(table: string, options?: QueryOptions): Promise<T[]> {
    const t = resolveTable(table);
    let query;
    if (options?.columns && options.columns.length > 0) {
      const selectObj = Object.fromEntries(
        options.columns.map((c) => [c, columnOf(t, c)])
      );
      query = db.select(selectObj as any).from(t).$dynamic();
    } else {
      query = db.select().from(t).$dynamic();
    }

    const where = buildWhere(t, options?.constraints, options?.anyOf);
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
      try {
        const [row] = await db
          .insert(t)
          .values(clean(t, data) as never)
          .returning();
        return row as T;
      } catch (error) {
        throw translateWriteError(error);
      }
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
          ? { ...clean(t, data), updatedAt: new Date() }
          : clean(t, data);
      try {
        const [row] = await db
          .update(t)
          .set(payload as never)
          .where(eq(primaryKeyColumn(t), id))
          .returning();
        return (row ?? null) as T | null;
      } catch (error) {
        throw translateWriteError(error);
      }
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
        .values(clean(t, data) as never)
        .onConflictDoNothing({ target: target as never })
        .returning();
      return (row ?? null) as T | null;
    },

    async upsertMerge<T>(
      table: string,
      data: Record<string, unknown>,
      conflictTarget: string[],
    ): Promise<T> {
      const t = resolveTable(table);
      const cleaned = clean(t, data);
      const target = conflictTarget.map((field) => columnOf(t, field));

      // On conflict, update every supplied field except the conflict keys, and
      // bump updatedAt when the table has it (mirrors update()).
      const columns = getTableColumns(t) as Record<string, Column>;
      const set: Record<string, unknown> = {};
      for (const [field, value] of Object.entries(cleaned)) {
        if (!conflictTarget.includes(field)) set[field] = value;
      }
      if ("updatedAt" in columns) set.updatedAt = new Date();

      try {
        const [row] = await db
          .insert(t)
          .values(cleaned as never)
          .onConflictDoUpdate({ target: target as never, set: set as never })
          .returning();
        return row as T;
      } catch (error) {
        throw translateWriteError(error);
      }
    },

    async delete(table: string, id: string): Promise<void> {
      const t = resolveTable(table);
      await db.delete(t).where(eq(primaryKeyColumn(t), id));
    },

    async deleteMany(
      table: string,
      constraints: QueryConstraint[],
    ): Promise<void> {
      if (constraints.length === 0) {
        throw new Error("deleteMany needs at least one constraint");
      }
      const t = resolveTable(table);
      await db.delete(t).where(buildWhere(t, constraints));
    },

    async transaction<T>(
      work: (tx: DatabaseService) => Promise<T>,
      options?: TransactionOptions,
    ): Promise<T> {
      const config = options?.isolationLevel
        ? { isolationLevel: options.isolationLevel }
        : undefined;
      const maxAttempts =
        options?.isolationLevel === "serializable"
          ? SERIALIZABLE_MAX_ATTEMPTS
          : 1;

      for (let attempt = 1; ; attempt += 1) {
        try {
          return await db.transaction(
            (tx) => work(createDatabaseService(tx)),
            config,
          );
        } catch (error) {
          if (attempt < maxAttempts && isSerializationFailure(error)) continue;
          throw error;
        }
      }
    }
  };
}
