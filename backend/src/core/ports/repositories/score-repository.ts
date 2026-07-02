import type { CreateScoreInput, Score } from "../../entities/score";
import type { GenericRepository } from "./generic-repository";

export interface ScoreRepository
  extends GenericRepository<Score, CreateScoreInput> {
  /** The score for a registration, or null (scores are one-per-registration). */
  findByRegistration(registrationId: string): Promise<Score | null>;
  /** Scores for a set of registrations (e.g. all registrations in an event). */
  listByRegistrationIds(registrationIds: string[]): Promise<Score[]>;
}
