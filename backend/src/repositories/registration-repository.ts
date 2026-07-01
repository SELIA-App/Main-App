import type {
  CreateRegistrationInput,
  DatabaseService,
  Registration,
  RegistrationRepository,
  RegistrationStatus,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getRegistrationRepository(
  databaseService: DatabaseService,
): RegistrationRepository {
  const base = getGenericRepository<Registration, CreateRegistrationInput>(
    DatabaseTable.REGISTRATIONS,
    databaseService,
  );

  return {
    ...base,
    findBySubjectAndEvent(logtoSubject: string, eventId: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "logtoSubject", operator: "eq", value: logtoSubject },
      ]);
    },
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    listBySubject(logtoSubject: string) {
      return base.getAll({
        constraints: [
          { field: "logtoSubject", operator: "eq", value: logtoSubject },
        ],
      });
    },
    updateStatus(id: string, status: RegistrationStatus) {
      return base.update(id, { status });
    },
  };
}
