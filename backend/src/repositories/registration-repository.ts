import {
  type CreateRegistrationInput,
  type DatabaseService,
  type Registration,
  type RegistrationRepository,
  type RegistrationStatus,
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
    // `code` is the participant's global id, supplied by the use case (see
    // createRegistrationFn → participantRepository.ensureCode). The generic
    // insert is enough here; a duplicate (event, subject) unique violation
    // propagates for the use case to translate into a 409.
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
