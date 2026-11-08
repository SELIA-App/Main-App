import type {
  CreateParticipationInput,
  DatabaseService,
  Participation,
  ParticipationRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

/** Ids per `IN (...)` list, well under the driver's bind-parameter limit. */
const ID_CHUNK = 2000;

/** Main one first, then oldest first; the id keeps the order stable. */
export function compareParticipations(a: Participation, b: Participation) {
  if (a.isMain !== b.isMain) return a.isMain ? -1 : 1;
  return (
    a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id)
  );
}

export function getParticipationRepository(
  databaseService: DatabaseService,
): ParticipationRepository {
  const base = getGenericRepository<Participation, CreateParticipationInput>(
    DatabaseTable.PARTICIPATIONS,
    databaseService,
  );

  async function inChunks(registrationIds: string[]) {
    const found: Participation[] = [];
    for (let i = 0; i < registrationIds.length; i += ID_CHUNK) {
      found.push(
        ...(await base.getAll({
          constraints: [
            {
              field: "registrationId",
              operator: "in",
              value: registrationIds.slice(i, i + ID_CHUNK),
            },
          ],
        })),
      );
    }
    return found.sort(compareParticipations);
  }

  return {
    ...base,
    listByRegistrationIds(registrationIds) {
      return inChunks(registrationIds);
    },
    async updateMain(registrationId, fields) {
      const main = await base.findOne([
        { field: "registrationId", operator: "eq", value: registrationId },
        { field: "isMain", operator: "eq", value: true },
      ]);
      if (!main) return null;
      return base.update(main.id, fields);
    },
  };
}
