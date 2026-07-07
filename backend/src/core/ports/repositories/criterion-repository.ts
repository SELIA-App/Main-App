import type { CreateCriterionInput, Criterion } from "../../entities/scoring/criterion";
import type { GenericRepository } from "./generic-repository";

export interface CriterionRepository
  extends GenericRepository<Criterion, CreateCriterionInput> {
  listByEvent(eventId: string): Promise<Criterion[]>;
  listByEventCategory(eventId: string, categoryId: string): Promise<Criterion[]>;
}
