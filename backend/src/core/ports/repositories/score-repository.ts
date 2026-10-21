import type { CreateScoreInput, Score } from "../../entities/score";
import type { GenericRepository } from "./generic-repository";

export interface ScoreRepository extends GenericRepository<
  Score,
  CreateScoreInput
> {
  /** The score for an exact (registration, criterion, jury) key, or null. */
  findByKey(
    registrationId: string,
    criterionId: string,
    jurySubject: string,
  ): Promise<Score | null>;
  /** All scores for a registration (every jury, every criterion). */
  listByRegistration(registrationId: string): Promise<Score[]>;
  /** Scores for a set of registrations (fed to the scoring engine). */
  listByRegistrationIds(registrationIds: string[]): Promise<Score[]>;
  /** Insert, or update value/isFinished/source, on the unique key. */
  upsertScore(input: CreateScoreInput): Promise<Score>;
  /** Replace every non-jury score for one registration + criterion. */
  replaceAutomaticScore(input: CreateScoreInput): Promise<Score>;
}
