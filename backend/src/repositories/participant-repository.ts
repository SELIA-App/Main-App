import {
  UniqueConstraintError,
  type CreateParticipantInput,
  type DatabaseService,
  type ParticipantReference,
  type ParticipantRepository,
} from "../core";
import { allocateParticipantCode } from "../utils/participant-code";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getParticipantRepository(
  databaseService: DatabaseService,
): ParticipantRepository {
  const base = getGenericRepository<
    ParticipantReference,
    CreateParticipantInput
  >(DatabaseTable.PARTICIPANTS, databaseService);

  function findBySubject(logtoSubject: string) {
    return base.findOne([
      { field: "logtoSubject", operator: "eq", value: logtoSubject },
    ]);
  }

  async function isCodeTaken(code: string): Promise<boolean> {
    const found = await base.findOne([
      { field: "code", operator: "eq", value: code },
    ]);
    return found !== null;
  }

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
      return (await findBySubject(logtoSubject)) !== null;
    },
    findBySubject,
    findByCode(code: string) {
      return base.findOne([{ field: "code", operator: "eq", value: code }]);
    },
    async ensureCode(logtoSubject: string) {
      const existing = await findBySubject(logtoSubject);
      if (existing?.code) return existing.code;
      if (!existing) {
        throw new Error(`Participant not provisioned: ${logtoSubject}`);
      }

      // Draw a globally-unique code and claim it. On a lost race — either
      // another participant took our candidate, or a concurrent registration
      // for THIS participant already set a code — re-read: reuse the code that
      // won, or draw again if ours is still unset.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const code = await allocateParticipantCode(isCodeTaken);
        try {
          await base.update(logtoSubject, { code });
          return code;
        } catch (error) {
          if (error instanceof UniqueConstraintError && attempt < 4) {
            const current = await findBySubject(logtoSubject);
            if (current?.code) return current.code;
            continue;
          }
          throw error;
        }
      }
      throw new Error("Could not allocate a unique participant code");
    },
  };
}
