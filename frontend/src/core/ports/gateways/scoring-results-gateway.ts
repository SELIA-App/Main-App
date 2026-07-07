import type { ScopeResultsDto } from "../../entities";

/** Read-only scoring results/ranking — under `read:scores`. */
export interface ScoringResultsGateway {
  categoryResults(
    eventId: string,
    categoryId: string,
  ): Promise<ScopeResultsDto>;
  subcategoryResults(
    eventId: string,
    subcategoryId: string,
  ): Promise<ScopeResultsDto>;
}
