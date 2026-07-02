import type {
  CategoryRepository,
  DatabaseService,
  EventRepository,
  EventTypeRepository,
  LoggerService,
  ParticipantDirectory,
  ParticipantRepository,
  RateLimitService,
  RegistrationRepository,
  RepositoryHost,
  SchoolRepository,
  SchoolTypeRepository,
  ScoreRepository,
  ServiceHost,
  SubcategoryRepository,
  TokenVerifier,
} from "../core";
import { repositoryHost } from "../repositories";
import { serviceHost } from "../services";

export interface ServerDependencies {
  serviceHost: ServiceHost;
  repositoryHost: RepositoryHost;
  databaseService: DatabaseService;
  loggerService: LoggerService;
  rateLimitService: RateLimitService;
  tokenVerifier: TokenVerifier;
  participantDirectory: ParticipantDirectory;
  eventTypeRepository: EventTypeRepository;
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  registrationRepository: RegistrationRepository;
  participantRepository: ParticipantRepository;
  schoolRepository: SchoolRepository;
  schoolTypeRepository: SchoolTypeRepository;
  scoreRepository: ScoreRepository;
}

export function createServerDependencies(): ServerDependencies {
  const databaseService = serviceHost.getDatabaseService();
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
  const registrationRepository =
    repositoryHost.getRegistrationRepository(databaseService);
  const participantRepository =
    repositoryHost.getParticipantRepository(databaseService);
  const schoolRepository = repositoryHost.getSchoolRepository(databaseService);
  const schoolTypeRepository =
    repositoryHost.getSchoolTypeRepository(databaseService);
  const scoreRepository = repositoryHost.getScoreRepository(databaseService);

  return {
    serviceHost,
    repositoryHost,
    databaseService,
    loggerService,
    rateLimitService,
    tokenVerifier,
    participantDirectory,
    eventTypeRepository,
    eventRepository,
    categoryRepository,
    subcategoryRepository,
    registrationRepository,
    participantRepository,
    schoolRepository,
    schoolTypeRepository,
    scoreRepository,
  };
}
