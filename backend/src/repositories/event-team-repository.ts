import type {
  DatabaseService,
  EventTeamMember,
  EventTeamRepository,
} from "../core";
import { DatabaseTable } from "./config";

export function getEventTeamRepository(
  databaseService: DatabaseService,
): EventTeamRepository {
  return {
    listByEvent(eventId) {
      return databaseService.getAll<EventTeamMember>(
        DatabaseTable.EVENT_TEAM_MEMBERS,
        {
          constraints: [{ field: "eventId", operator: "eq", value: eventId }],
          orderBy: { field: "createdAt", direction: "asc" },
        },
      );
    },
    async add(eventId, subjects, addedBy) {
      for (const memberSubject of new Set(subjects)) {
        await databaseService.upsert(
          DatabaseTable.EVENT_TEAM_MEMBERS,
          { eventId, memberSubject, addedBy },
          ["eventId", "memberSubject"],
        );
      }
    },
    async remove(eventId, subject) {
      await databaseService.deleteMany(DatabaseTable.EVENT_TEAM_MEMBERS, [
        { field: "eventId", operator: "eq", value: eventId },
        { field: "memberSubject", operator: "eq", value: subject },
      ]);
    },
  };
}
