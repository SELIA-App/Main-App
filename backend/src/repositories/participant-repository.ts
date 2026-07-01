import type {
  CreateParticipantInput,
  DatabaseService,
  ParticipantReference,
  ParticipantRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getParticipantRepository(
  databaseService: DatabaseService,
): ParticipantRepository {
  const base = getGenericRepository<
    ParticipantReference,
    CreateParticipantInput
  >(DatabaseTable.PARTICIPANTS, databaseService);

  return {
    ...base,
    async ensure(logtoSubject: string) {
      await databaseService.upsert(
        DatabaseTable.PARTICIPANTS,
        { logtoSubject },
        ["logtoSubject"],
      );
    },
    async exists(logtoSubject: string) {
      const found = await base.findOne([
        { field: "logtoSubject", operator: "eq", value: logtoSubject },
      ]);
      return found !== null;
    },
    findBySubject(logtoSubject: string) {
      return base.findOne([
        { field: "logtoSubject", operator: "eq", value: logtoSubject },
      ]);
    },
  };
}
