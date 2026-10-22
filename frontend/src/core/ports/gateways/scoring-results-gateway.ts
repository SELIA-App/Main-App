import type { ScopeResultsDto } from "../../entities";

/** Read-only scoring results/ranking — for scoring admins, coordinators, jurors and `service:read-scores`. */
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
