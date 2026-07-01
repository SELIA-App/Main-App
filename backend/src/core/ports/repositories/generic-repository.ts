import type { QueryConstraint, QueryOptions } from "../services/database-service";

/**
 * Generic repository over the {@link DatabaseService}, parameterized by a domain
 * entity and its create-input shape. Specific repositories are built on top of
 * this (see {@link EventRepository} etc.) and extend it with domain-specific
 * queries when they need something more than the generic operations.
 */
export interface GenericRepository<TEntity, TCreateInput> {
  get(id: string): Promise<TEntity | null>;
  findOne(constraints: QueryConstraint[]): Promise<TEntity | null>;
  getAll(options?: QueryOptions): Promise<TEntity[]>;
  create(data: TCreateInput): Promise<TEntity>;
  update(id: string, data: Partial<TEntity>): Promise<TEntity | null>;
  delete(id: string): Promise<void>;
}
