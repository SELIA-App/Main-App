import type { DatabaseService } from "../services/database-service";
import type { CategoryRepository } from "./category-repository";
import type { EventRepository } from "./event-repository";
import type { EventTypeRepository } from "./event-type-repository";
import type { ParticipantRepository } from "./participant-repository";
import type { RegistrationRepository } from "./registration-repository";
import type {
  SchoolRepository,
  SchoolTypeRepository,
} from "./school-repository";
import type { SubcategoryRepository } from "./subcategory-repository";
import type { ScoreRepository } from "./score-repository";

export interface RepositoryHost {
  getEventTypeRepository(databaseService: DatabaseService): EventTypeRepository;
  getEventRepository(databaseService: DatabaseService): EventRepository;
  getCategoryRepository(databaseService: DatabaseService): CategoryRepository;
  getSubcategoryRepository(
    databaseService: DatabaseService,
  ): SubcategoryRepository;
  getRegistrationRepository(
    databaseService: DatabaseService,
  ): RegistrationRepository;
  getParticipantRepository(
    databaseService: DatabaseService,
  ): ParticipantRepository;
  getSchoolRepository(databaseService: DatabaseService): SchoolRepository;
  getSchoolTypeRepository(
    databaseService: DatabaseService,
  ): SchoolTypeRepository;
  getScoreRepository(databaseService: DatabaseService): ScoreRepository;
}
