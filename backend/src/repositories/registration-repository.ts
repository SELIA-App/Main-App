import type {
  CreateRegistrationInput,
  DatabaseService,
  Registration,
  RegistrationRepository,
  RegistrationStatus,
} from "../core";
import { allocateParticipantCode } from "../utils/participant-code";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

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
      // 5-digit code unique within the event before inserting.
      const code = await allocateParticipantCode((candidate) =>
        isCodeTaken(data.eventId, candidate),
      );
      return base.create({ ...data, code } as CreateRegistrationInput);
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
