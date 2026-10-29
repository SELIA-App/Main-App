/**
 * Generic, storage-agnostic data-access port. Inner layers depend only on this
 * interface and its plain types — never on a concrete driver (Postgres/Drizzle
 * live behind the implementation). The concrete adapter maps a logical table
 * name to its storage table.
 *
 * Field names in constraints/order refer to the ENTITY field names (the same
 * names used on domain entities); the adapter maps them to physical columns.
 */

export type FilterOperator =
  | "eq"
  | "ne"
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "in"
  | "like";

export interface QueryConstraint {
  field: string;
  operator: FilterOperator;
  value: unknown;
}

export interface PaginationOptions {
  limit?: number;
  offset?: number;
}

export interface OrderByOptions {
  field: string;
  direction: "asc" | "desc";
}

export interface QueryOptions {
  constraints?: QueryConstraint[];
  /**
   * Rows must also match at least one of these groups (each group's
   * constraints are AND-ed, the groups OR-ed). Empty or absent = no extra
   * condition.
   */
  anyOf?: QueryConstraint[][];
  pagination?: PaginationOptions;
  orderBy?: OrderByOptions;
  columns?: string[];
}

/** Transaction isolation levels (a subset the underlying store supports). */
export type IsolationLevel =
  | "read committed"
  | "repeatable read"
  | "serializable";

export interface TransactionOptions {
  /**
   * When "serializable", the adapter also transparently retries the unit of
   * work a few times on serialization failures — so callers can express a
   * "check-then-write" invariant safely without hand-rolling retry loops.
   */
  isolationLevel?: IsolationLevel;
}

export interface DatabaseService {
  /** Fetch a single record by its primary key. */
  get<T>(table: string, id: string): Promise<T | null>;

  /** Fetch the first record matching the given constraints. */
  findOne<T>(table: string, constraints: QueryConstraint[]): Promise<T | null>;

  /** Fetch records matching the given options (constraints, order, paging). */
  getAll<T>(table: string, options?: QueryOptions): Promise<T[]>;

  /** Insert a record and return the stored row. */
  create<T>(table: string, data: Record<string, unknown>): Promise<T>;

  /** Update a record by primary key and return the stored row (or null). */
  update<T>(
    table: string,
    id: string,
    data: Record<string, unknown>,
  ): Promise<T | null>;

  /**
   * Insert a record, doing nothing on conflict against `conflictTarget`
   * (entity field names). Returns the inserted row, or null if it already
   * existed. Idempotent.
   */
  upsert<T>(
    table: string,
    data: Record<string, unknown>,
    conflictTarget: string[],
  ): Promise<T | null>;

  /**
   * Insert a record, or — on conflict against `conflictTarget` (entity field
   * names) — UPDATE every other supplied field to the new values. A single
   * atomic statement (`INSERT … ON CONFLICT DO UPDATE`), so it is race-free
   * where a read-then-write would not be. Always returns the stored row.
   */
  upsertMerge<T>(
    table: string,
    data: Record<string, unknown>,
    conflictTarget: string[],
  ): Promise<T>;

  /** Delete every record matching the constraints (at least one is required). */
  deleteMany(table: string, constraints: QueryConstraint[]): Promise<void>;

  /** Delete a record by primary key. */
  delete(table: string, id: string): Promise<void>;

  /**
   * Run `work` inside a database transaction: all writes commit together or
   * roll back together (including on a thrown error). The `tx` handed to `work`
   * is a {@link DatabaseService} bound to the transaction — use it (and repos
   * built on it) for every read/write that must be atomic.
   */
  transaction<T>(
    work: (tx: DatabaseService) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T>;
}
