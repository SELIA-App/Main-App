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
  | "in";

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
  pagination?: PaginationOptions;
  orderBy?: OrderByOptions;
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

  /** Delete a record by primary key. */
  delete(table: string, id: string): Promise<void>;
}
