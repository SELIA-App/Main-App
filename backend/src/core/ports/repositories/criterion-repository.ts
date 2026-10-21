import type { CreateCriterionInput, Criterion } from "../../entities/scoring/criterion";
import type { GenericRepository } from "./generic-repository";

export interface CriterionRepository
  extends GenericRepository<Criterion, CreateCriterionInput> {
  listByEvent(eventId: string | null): Promise<Criterion[]>;
  listByEventCategory(eventId: string | null, categoryId: string): Promise<Criterion[]>;
}
