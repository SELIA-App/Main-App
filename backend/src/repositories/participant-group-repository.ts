import type {
  CreateParticipantGroupInput,
  DatabaseService,
  ParticipantGroup,
  ParticipantGroupRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getParticipantGroupRepository(
  databaseService: DatabaseService,
): ParticipantGroupRepository {
  const base = getGenericRepository<
    ParticipantGroup,
    CreateParticipantGroupInput
  >(DatabaseTable.PARTICIPANT_GROUPS, databaseService);

  return {
    ...base,
    listByEventCategory(eventId: string, categoryId: string) {
      return base.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          { field: "categoryId", operator: "eq", value: categoryId },
        ],
        orderBy: { field: "name", direction: "asc" },
      });
    },
    findByExternalId(eventId: string, externalId: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "externalId", operator: "eq", value: externalId },
      ]);
    },
  };
}
