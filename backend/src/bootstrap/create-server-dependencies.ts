import type {
  AuditLogRepository,
  BusAssignmentRepository,
  BusRepository,
  Clock,
  CategoryRepository,
  CriterionRepository,
  DatabaseService,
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
  EventRepository,
  EventScoringConfigRepository,
  EventTypeRepository,
  JuryAssignmentRepository,
  LoggerService,
  ParticipantDirectory,
  ParticipantGroupRepository,
  ParticipantRepository,
  PhaseRepository,
  RateLimitService,
  ParticipationRepository,
  RegistrationRepository,
  RepositoryHost,
  SchoolRepository,
  ScoreRepository,
  ScoringActivityLog,
  ServiceHost,
  SubcategoryRepository,
  CategoryLabelRepository,
  SubstitutionStrategy,
  ScheduleCache,
  ScheduleEntryChangeRepository,
  ScheduleEntryOwnerRepository,
  EventTeamRepository,
  WorkDeclarationRepository,
  WorkDeclarationSignatureRepository,
  ScheduleEntryRepository,
  ScheduleLocationRepository,
  ScheduleRepository,
  TokenVerifier,
  UnitOfWork,
} from "../core";
import { systemClock } from "../core";
import { createInMemoryScheduleCache } from "../infrastructure/cache/in-memory-schedule-cache";
import { createInMemoryScoringActivityLog } from "../infrastructure/cache/scoring-activity-log";
import { repositoryHost } from "../repositories";
import { serviceHost } from "../services";
import { StudentToStudentSubstitutionStrategy } from "../services/substitution/student-to-student-strategy";
import { createUnitOfWork } from "./create-unit-of-work";

export interface ServerDependencies {
  serviceHost: ServiceHost;
  repositoryHost: RepositoryHost;
  databaseService: DatabaseService;
  unitOfWork: UnitOfWork;
  loggerService: LoggerService;
  rateLimitService: RateLimitService;
  tokenVerifier: TokenVerifier;
  participantDirectory: ParticipantDirectory;
  eventTypeRepository: EventTypeRepository;
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  categoryLabelRepository: CategoryLabelRepository;
  registrationRepository: RegistrationRepository;
  participationRepository: ParticipationRepository;
  participantRepository: ParticipantRepository;
  schoolRepository: SchoolRepository;
  scoreRepository: ScoreRepository;
  criterionRepository: CriterionRepository;
  phaseRepository: PhaseRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
  juryAssignmentRepository: JuryAssignmentRepository;
  participantGroupRepository: ParticipantGroupRepository;
  hotelRepository: HotelRepository;
  eventHotelRepository: EventHotelRepository;
  roomRepository: RoomRepository;
  roomAssignmentRepository: RoomAssignmentRepository;
  travelGroupRepository: TravelGroupRepository;
  travelGroupOverrideRepository: TravelGroupOverrideRepository;
  groupPlacementRepository: GroupPlacementRepository;
  placementRunRepository: PlacementRunRepository;
  busRepository: BusRepository;
  busAssignmentRepository: BusAssignmentRepository;
  transportOptionGroupRepository: TransportOptionGroupRepository;
  participantLogisticsRepository: ParticipantLogisticsRepository;
  participantPaymentRepository: ParticipantPaymentRepository;
  auditLogRepository: AuditLogRepository;
  scheduleRepository: ScheduleRepository;
  scheduleLocationRepository: ScheduleLocationRepository;
  scheduleEntryRepository: ScheduleEntryRepository;
  scheduleEntryOwnerRepository: ScheduleEntryOwnerRepository;
  scheduleEntryChangeRepository: ScheduleEntryChangeRepository;
  eventTeamRepository: EventTeamRepository;
  workDeclarationRepository: WorkDeclarationRepository;
  workDeclarationSignatureRepository: WorkDeclarationSignatureRepository;
  /** The stored Schedule per event, cleared by every Schedule write (see `app/schedule/snapshot.ts`). */
  scheduleCache: ScheduleCache;
  /** The current time; injectable so Schedule marks are testable. */
  clock: Clock;
  substitutionStrategy: SubstitutionStrategy;
  /** The recent scoring changes, for organizers' activity feed (process-local). */
  scoringActivityLog: ScoringActivityLog;
}

export function createServerDependencies(): ServerDependencies {
  const databaseService = serviceHost.getDatabaseService();
  const unitOfWork = createUnitOfWork(databaseService, repositoryHost);
  const loggerService = serviceHost.getLoggerService();
  const rateLimitService = serviceHost.getRateLimitService();
  const tokenVerifier = serviceHost.getTokenVerifier();
  const participantDirectory = serviceHost.getParticipantDirectory();

  const eventTypeRepository =
    repositoryHost.getEventTypeRepository(databaseService);
  const eventRepository = repositoryHost.getEventRepository(databaseService);
  const categoryRepository =
    repositoryHost.getCategoryRepository(databaseService);
  const subcategoryRepository =
    repositoryHost.getSubcategoryRepository(databaseService);
  const categoryLabelRepository =
    repositoryHost.getCategoryLabelRepository(databaseService);
  const registrationRepository =
    repositoryHost.getRegistrationRepository(databaseService);
  const participationRepository =
    repositoryHost.getParticipationRepository(databaseService);
  const participantRepository =
    repositoryHost.getParticipantRepository(databaseService);
  const schoolRepository = repositoryHost.getSchoolRepository(databaseService);
  const scoreRepository = repositoryHost.getScoreRepository(databaseService);
  const criterionRepository =
    repositoryHost.getCriterionRepository(databaseService);
  const phaseRepository = repositoryHost.getPhaseRepository(databaseService);
  const eventScoringConfigRepository =
    repositoryHost.getEventScoringConfigRepository(databaseService);
  const juryAssignmentRepository =
    repositoryHost.getJuryAssignmentRepository(databaseService);
  const participantGroupRepository =
    repositoryHost.getParticipantGroupRepository(databaseService);
  const hotelRepository = repositoryHost.getHotelRepository(databaseService);
  const eventHotelRepository =
    repositoryHost.getEventHotelRepository(databaseService);
  const roomRepository = repositoryHost.getRoomRepository(databaseService);
  const roomAssignmentRepository =
    repositoryHost.getRoomAssignmentRepository(databaseService);
  const travelGroupRepository =
    repositoryHost.getTravelGroupRepository(databaseService);
  const travelGroupOverrideRepository =
    repositoryHost.getTravelGroupOverrideRepository(databaseService);
  const groupPlacementRepository =
    repositoryHost.getGroupPlacementRepository(databaseService);
  const placementRunRepository =
    repositoryHost.getPlacementRunRepository(databaseService);
  const busRepository = repositoryHost.getBusRepository(databaseService);
  const busAssignmentRepository =
    repositoryHost.getBusAssignmentRepository(databaseService);
  const transportOptionGroupRepository =
    repositoryHost.getTransportOptionGroupRepository(databaseService);
  const participantLogisticsRepository =
    repositoryHost.getParticipantLogisticsRepository(databaseService);
  const participantPaymentRepository =
    repositoryHost.getParticipantPaymentRepository(databaseService);
  const auditLogRepository =
    repositoryHost.getAuditLogRepository(databaseService);

  return {
    serviceHost,
    repositoryHost,
    databaseService,
    unitOfWork,
    loggerService,
    rateLimitService,
    tokenVerifier,
    participantDirectory,
    eventTypeRepository,
    eventRepository,
    categoryRepository,
    subcategoryRepository,
    categoryLabelRepository,
    registrationRepository,
    participationRepository,
    participantRepository,
    schoolRepository,
    scoreRepository,
    criterionRepository,
    phaseRepository,
    eventScoringConfigRepository,
    juryAssignmentRepository,
    participantGroupRepository,
    hotelRepository,
    eventHotelRepository,
    roomRepository,
    roomAssignmentRepository,
    travelGroupRepository,
    travelGroupOverrideRepository,
    groupPlacementRepository,
    placementRunRepository,
    busRepository,
    busAssignmentRepository,
    transportOptionGroupRepository,
    participantLogisticsRepository,
    participantPaymentRepository,
    auditLogRepository,
    scheduleRepository: repositoryHost.getScheduleRepository(databaseService),
    scheduleLocationRepository:
      repositoryHost.getScheduleLocationRepository(databaseService),
    scheduleEntryRepository:
      repositoryHost.getScheduleEntryRepository(databaseService),
    scheduleEntryOwnerRepository:
      repositoryHost.getScheduleEntryOwnerRepository(databaseService),
    scheduleEntryChangeRepository:
      repositoryHost.getScheduleEntryChangeRepository(databaseService),
    eventTeamRepository: repositoryHost.getEventTeamRepository(databaseService),
    workDeclarationRepository:
      repositoryHost.getWorkDeclarationRepository(databaseService),
    workDeclarationSignatureRepository:
      repositoryHost.getWorkDeclarationSignatureRepository(databaseService),
    scheduleCache: createInMemoryScheduleCache(),
    clock: systemClock,
    substitutionStrategy: new StudentToStudentSubstitutionStrategy(),
    scoringActivityLog: createInMemoryScoringActivityLog(),
  };
}
