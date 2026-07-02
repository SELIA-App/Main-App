import type {
  CreateScoreInput,
  DatabaseService,
  Score,
  ScoreRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getScoreRepository(
  databaseService: DatabaseService,
): ScoreRepository {
  const base = getGenericRepository<Score, CreateScoreInput>(
    DatabaseTable.SCORES,
    databaseService,
  );

  return {
    ...base,
    findByRegistration(registrationId: string) {
      return base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
      ]);
    },
    listByRegistrationIds(registrationIds: string[]) {
      if (registrationIds.length === 0) {
        return Promise.resolve([]);
      }
      return base.getAll({
        constraints: [
          { field: "registrationId", operator: "in", value: registrationIds },
        ],
      });
    },
  };
}
