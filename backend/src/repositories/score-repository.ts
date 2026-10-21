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
    upsertScore(input: CreateScoreInput) {
      // Atomic insert-or-update on the (registration, criterion, jury) unique
      // key — race-free where the previous find-then-write was not, and safe for
      // concurrent jury/ingest writes to the same cell.
      return databaseService.upsertMerge<Score>(DatabaseTable.SCORES, input, [
        "registrationId",
        "criterionId",
        "jurySubject",
      ]);
    },
    async replaceAutomaticScore(input: CreateScoreInput) {
      const existing = await base.getAll({
        constraints: [
          {
            field: "registrationId",
            operator: "eq",
            value: input.registrationId,
          },
          {
            field: "criterionId",
            operator: "eq",
            value: input.criterionId,
          },
          {
            field: "source",
            operator: "in",
            value: ["automatic", "moodle"],
          },
        ],
      });
      for (const score of existing) await base.delete(score.id);
      return databaseService.upsertMerge<Score>(DatabaseTable.SCORES, input, [
        "registrationId",
        "criterionId",
        "jurySubject",
      ]);
    },
  };
}
