import type { CreatePhaseInput, Phase } from "../../entities/scoring/phase";
import type { GenericRepository } from "./generic-repository";

export interface PhaseRepository
  extends GenericRepository<Phase, CreatePhaseInput> {
  listByEvent(eventId: string): Promise<Phase[]>;
}
