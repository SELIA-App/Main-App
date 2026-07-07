import type {
  CreateJuryAssignmentInput,
  DatabaseService,
  JuryAssignment,
  JuryAssignmentRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getJuryAssignmentRepository(
  databaseService: DatabaseService,
): JuryAssignmentRepository {
  const base = getGenericRepository<JuryAssignment, CreateJuryAssignmentInput>(
    DatabaseTable.JURY_ASSIGNMENTS,
    databaseService,
  );

  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    listByJury(eventId: string, jurySubject: string) {
      return base.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          { field: "jurySubject", operator: "eq", value: jurySubject },
        ],
      });
    },
    listBySubject(jurySubject: string) {
      return base.getAll({
        constraints: [
          { field: "jurySubject", operator: "eq", value: jurySubject },
        ],
      });
    },
  };
}
