import type { DatabaseService } from "../services/database-service";
import type { AuditLogRepository } from "./audit-log-repository";
import type { EventTeamRepository } from "./event-team-repository";
import type {
  WorkDeclarationRepository,
  WorkDeclarationSignatureRepository,
} from "./work-declaration-repository";
import type {
  ScheduleEntryChangeRepository,
  ScheduleEntryOwnerRepository,
  ScheduleEntryRepository,
  ScheduleLocationRepository,
  ScheduleRepository,
} from "./schedule-repository";
import type { CategoryRepository } from "./category-repository";
import type { EventRepository } from "./event-repository";
import type { EventTypeRepository } from "./event-type-repository";
import type { ParticipantRepository } from "./participant-repository";
import type { ParticipationRepository } from "./participation-repository";
import type { RegistrationRepository } from "./registration-repository";
import type { SchoolRepository } from "./school-repository";
import type { SubcategoryRepository } from "./subcategory-repository";
import type { CategoryLabelRepository } from "./category-label-repository";
import type { ScoreRepository } from "./score-repository";
import type { CriterionRepository } from "./criterion-repository";
import type { PhaseRepository } from "./phase-repository";
import type { EventScoringConfigRepository } from "./event-scoring-config-repository";
import type { JuryAssignmentRepository } from "./jury-assignment-repository";
import type { ParticipantGroupRepository } from "./participant-group-repository";
import type {
  BusAssignmentRepository,
  BusRepository,
  EventHotelRepository,
  GroupPlacementRepository,
  HotelRepository,
  ParticipantLogisticsRepository,
  ParticipantPaymentRepository,
  PlacementRunRepository,
  RoomAssignmentRepository,
  RoomRepository,
  TransportOptionGroupRepository,
  TravelGroupOverrideRepository,
  TravelGroupRepository,
} from "./accommodation-repository";

export interface RepositoryHost {
  getEventTypeRepository(databaseService: DatabaseService): EventTypeRepository;
  getEventRepository(databaseService: DatabaseService): EventRepository;
  getCategoryRepository(databaseService: DatabaseService): CategoryRepository;
  getSubcategoryRepository(
    databaseService: DatabaseService,
  ): SubcategoryRepository;
  getCategoryLabelRepository(
    databaseService: DatabaseService,
  ): CategoryLabelRepository;
  getRegistrationRepository(
    databaseService: DatabaseService,
  ): RegistrationRepository;
  getParticipationRepository(
    databaseService: DatabaseService,
  ): ParticipationRepository;
  getParticipantRepository(
    databaseService: DatabaseService,
  ): ParticipantRepository;
  getSchoolRepository(databaseService: DatabaseService): SchoolRepository;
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
  // Accommodation & logistics
  getHotelRepository(databaseService: DatabaseService): HotelRepository;
  getEventHotelRepository(
    databaseService: DatabaseService,
  ): EventHotelRepository;
  getRoomRepository(databaseService: DatabaseService): RoomRepository;
  getRoomAssignmentRepository(
    databaseService: DatabaseService,
  ): RoomAssignmentRepository;
  getTravelGroupRepository(
    databaseService: DatabaseService,
  ): TravelGroupRepository;
  getTravelGroupOverrideRepository(
    databaseService: DatabaseService,
  ): TravelGroupOverrideRepository;
  getGroupPlacementRepository(
    databaseService: DatabaseService,
  ): GroupPlacementRepository;
  getPlacementRunRepository(
    databaseService: DatabaseService,
  ): PlacementRunRepository;
  getBusRepository(databaseService: DatabaseService): BusRepository;
  getBusAssignmentRepository(
    databaseService: DatabaseService,
  ): BusAssignmentRepository;
  getTransportOptionGroupRepository(
    databaseService: DatabaseService,
  ): TransportOptionGroupRepository;
  getParticipantLogisticsRepository(
    databaseService: DatabaseService,
  ): ParticipantLogisticsRepository;
  getParticipantPaymentRepository(
    databaseService: DatabaseService,
  ): ParticipantPaymentRepository;
  getAuditLogRepository(databaseService: DatabaseService): AuditLogRepository;
  getScheduleRepository(databaseService: DatabaseService): ScheduleRepository;
  getScheduleLocationRepository(
    databaseService: DatabaseService,
  ): ScheduleLocationRepository;
  getScheduleEntryRepository(
    databaseService: DatabaseService,
  ): ScheduleEntryRepository;
  getScheduleEntryOwnerRepository(
    databaseService: DatabaseService,
  ): ScheduleEntryOwnerRepository;
  getScheduleEntryChangeRepository(
    databaseService: DatabaseService,
  ): ScheduleEntryChangeRepository;
  getEventTeamRepository(databaseService: DatabaseService): EventTeamRepository;
  getWorkDeclarationRepository(
    databaseService: DatabaseService,
  ): WorkDeclarationRepository;
  getWorkDeclarationSignatureRepository(
    databaseService: DatabaseService,
  ): WorkDeclarationSignatureRepository;
}
