import {
  UniqueConstraintError,
  type CreateRegistrationInput,
  type DatabaseService,
  type Registration,
  type RegistrationRepository,
  type RegistrationStatus,
} from "../core";
import { allocateParticipantCode } from "../utils/participant-code";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

/** The (event, code) unique index — see the registrations table schema. */
const CODE_CONSTRAINT = "registrations_event_code_unique";

export function getRegistrationRepository(
  databaseService: DatabaseService,
): RegistrationRepository {
  const base = getGenericRepository<Registration, CreateRegistrationInput>(
    DatabaseTable.REGISTRATIONS,
    databaseService,
  );

  async function isCodeTaken(eventId: string, code: string): Promise<boolean> {
    const found = await base.findOne([
      { field: "eventId", operator: "eq", value: eventId },
      { field: "code", operator: "eq", value: code },
    ]);
    return found !== null;
  }

  return {
    ...base,
    async create(data: CreateRegistrationInput) {
      // `code` is server-assigned (not part of the caller's input): draw a
      // 5-digit code unique within the event before inserting. The pre-check
      // avoids collisions in the common case; if a concurrent insert still
      // grabs the same code (the (event, code) unique index fires), draw a new
      // one and retry. Any OTHER unique violation (e.g. duplicate registration)
      // propagates for the use case to handle.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const code = await allocateParticipantCode((candidate) =>
          isCodeTaken(data.eventId, candidate),
        );
        try {
          return await base.create({ ...data, code } as CreateRegistrationInput);
        } catch (error) {
          if (
            error instanceof UniqueConstraintError &&
            error.constraint === CODE_CONSTRAINT &&
            attempt < 4
          ) {
            continue;
          }
          throw error;
        }
      }
      throw new Error("Could not allocate a unique participant code");
    },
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
