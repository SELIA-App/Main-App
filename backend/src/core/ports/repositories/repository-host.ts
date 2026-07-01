import type { DatabaseService } from "../services/database-service";
import type { CategoryRepository } from "./category-repository";
import type { EventRepository } from "./event-repository";
import type { ParticipantRepository } from "./participant-repository";
import type { RegistrationRepository } from "./registration-repository";
import type {
  SchoolRepository,
  SchoolTypeRepository,
} from "./school-repository";

export interface RepositoryHost {
  getEventRepository(databaseService: DatabaseService): EventRepository;
  getCategoryRepository(databaseService: DatabaseService): CategoryRepository;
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
}
