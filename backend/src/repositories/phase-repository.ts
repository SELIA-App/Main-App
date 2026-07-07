import type {
  CreatePhaseInput,
  DatabaseService,
  Phase,
  PhaseRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getPhaseRepository(
  databaseService: DatabaseService,
): PhaseRepository {
  const base = getGenericRepository<Phase, CreatePhaseInput>(
    DatabaseTable.PHASES,
    databaseService,
  );

  return {
    ...base,
    listByEvent(eventId: string) {
      return base.getAll({
        constraints: [{ field: "eventId", operator: "eq", value: eventId }],
        orderBy: { field: "order", direction: "asc" },
      });
    },
  };
}
