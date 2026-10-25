import {
  type CreateRegistrationInput,
  type DatabaseService,
  type Registration,
  type RegistrationRepository,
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
        {
          field: "status",
          operator: "in",
          value: ["confirmed", "waitlisted"],
        },
      ]);
    },
    findAdminCancelledBySubjectAndEvent(logtoSubject: string, eventId: string) {
      return base.findOne([
        { field: "eventId", operator: "eq", value: eventId },
        { field: "logtoSubject", operator: "eq", value: logtoSubject },
        {
          field: "status",
          operator: "eq",
          value: "cancelled_by_admin",
        },
      ]);
    },
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
      });
    },
    async countConfirmedByEvent(eventId: string) {
      // Only the ids are loaded: a cheap read for a frequently polled count.
      const rows = await base.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          { field: "status", operator: "eq", value: "confirmed" },
        ],
        columns: ["id"],
      });
      return rows.length;
    },
    listBySubject(logtoSubject: string) {
      return base.getAll({
        constraints: [
          { field: "logtoSubject", operator: "eq", value: logtoSubject },
          {
            field: "status",
            operator: "in",
            value: ["confirmed", "waitlisted", "cancelled_by_admin"],
          },
        ],
      });
    },
    async listSubjectsWithRegistrations() {
      const rows = await base.getAll({
        columns: ["logtoSubject", "guardianSubject"],
      });
      const subjects = new Set<string>();
      for (const row of rows) {
        subjects.add(row.logtoSubject);
        if (row.guardianSubject) subjects.add(row.guardianSubject);
      }
      return [...subjects];
    },
    cancelWithSubstitutionMetadata(id, data) {
      return base.update(id, {
        status: "cancelled_by_admin",
        cancellationReason: data.cancellationReason,
        cancelledAt: data.cancelledAt,
        cancelledBySubject: data.cancelledBySubject,
      });
    },
  };
}
