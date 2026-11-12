import {
  CriterionNameTakenError,
  UniqueConstraintError,
  type CreateCriterionInput,
  type Criterion,
  type CriterionRepository,
  type DatabaseService,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

/** Unique index on (event, category, age group, lower(trim(name))). */
const CRITERION_NAME_INDEX = "criteria_name_unique";

export function getCriterionRepository(
  databaseService: DatabaseService,
): CriterionRepository {
  const base = getGenericRepository<Criterion, CreateCriterionInput>(
    DatabaseTable.CRITERIA,
    databaseService,
  );

  /** The one place a duplicate name becomes a caller-facing 409. */
  async function nameChecked<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (
        error instanceof UniqueConstraintError &&
        error.constraint === CRITERION_NAME_INDEX
      ) {
        throw new CriterionNameTakenError();
      }
      throw error;
    }
  }

  return {
    ...base,
    create: (data: CreateCriterionInput) => nameChecked(() => base.create(data)),
    update: (id: string, data: Partial<Criterion>) =>
      nameChecked(() => base.update(id, data)),
    listByEvent(eventId: string | null) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "position", direction: "asc" },
      });
    },
    listByEventCategory(eventId: string | null, categoryId: string) {
      return base.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          { field: "categoryId", operator: "eq", value: categoryId },
        ],
        orderBy: { field: "position", direction: "asc" },
      });
    },
  };
}
