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
import type { CriterionRepository } from "./criterion-repository";
import type { PhaseRepository } from "./phase-repository";
import type { EventScoringConfigRepository } from "./event-scoring-config-repository";
import type { JuryAssignmentRepository } from "./jury-assignment-repository";
import type { ParticipantGroupRepository } from "./participant-group-repository";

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
  getCriterionRepository(databaseService: DatabaseService): CriterionRepository;
  getPhaseRepository(databaseService: DatabaseService): PhaseRepository;
  getEventScoringConfigRepository(
    databaseService: DatabaseService,
  ): EventScoringConfigRepository;
  getJuryAssignmentRepository(
    databaseService: DatabaseService,
  ): JuryAssignmentRepository;
  getParticipantGroupRepository(
    databaseService: DatabaseService,
  ): ParticipantGroupRepository;
}
