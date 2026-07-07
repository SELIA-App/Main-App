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

  const findByKey = (
    registrationId: string,
    criterionId: string,
    jurySubject: string,
  ) =>
    base.findOne([
      { field: "registrationId", operator: "eq", value: registrationId },
      { field: "criterionId", operator: "eq", value: criterionId },
      { field: "jurySubject", operator: "eq", value: jurySubject },
    ]);

  return {
    ...base,
    findByKey,
    listByRegistration(registrationId: string) {
      return base.getAll({
        constraints: [
          { field: "registrationId", operator: "eq", value: registrationId },
        ],
      });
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
    async upsertScore(input: CreateScoreInput) {
      const existing = await findByKey(
        input.registrationId,
        input.criterionId,
        input.jurySubject,
      );
      if (existing) {
        const updated = await base.update(existing.id, {
          value: input.value,
          isFinished: input.isFinished,
          source: input.source,
        });
        return updated ?? existing;
      }
      return base.create(input);
    },
  };
}
