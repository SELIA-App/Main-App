import type {
  DatabaseService,
  GenericRepository,
  QueryConstraint,
  QueryOptions,
} from "../core";

/**
 * Builds a generic repository bound to a table, delegating every operation to
 * the {@link DatabaseService}. Specific repositories spread this and add their
 * own domain queries (see event/registration/participant repositories).
 */
export function getGenericRepository<TEntity, TCreateInput>(
  table: string,
  databaseService: DatabaseService,
): GenericRepository<TEntity, TCreateInput> {
  return {
    get(id: string) {
      return databaseService.get<TEntity>(table, id);
    },
    findOne(constraints: QueryConstraint[]) {
      return databaseService.findOne<TEntity>(table, constraints);
    },
    getAll(options?: QueryOptions) {
      return databaseService.getAll<TEntity>(table, options);
    },
    create(data: TCreateInput) {
      return databaseService.create<TEntity>(
        table,
        data as Record<string, unknown>,
      );
    },
    update(id: string, data: Partial<TEntity>) {
      return databaseService.update<TEntity>(
        table,
        id,
        data as Record<string, unknown>,
      );
    },
    delete(id: string) {
      return databaseService.delete(table, id);
    },
  };
}
