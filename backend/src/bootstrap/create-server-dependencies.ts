import type {
  CategoryRepository,
  DatabaseService,
  EventRepository,
  LoggerService,
  ParticipantDirectory,
  ParticipantRepository,
  RateLimitService,
  RegistrationRepository,
  RepositoryHost,
  SchoolRepository,
  SchoolTypeRepository,
  ServiceHost,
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
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
  registrationRepository: RegistrationRepository;
  participantRepository: ParticipantRepository;
  schoolRepository: SchoolRepository;
  schoolTypeRepository: SchoolTypeRepository;
}

export function createServerDependencies(): ServerDependencies {
  const databaseService = serviceHost.getDatabaseService();
  const loggerService = serviceHost.getLoggerService();
  const rateLimitService = serviceHost.getRateLimitService();
  const tokenVerifier = serviceHost.getTokenVerifier();
  const participantDirectory = serviceHost.getParticipantDirectory();

  const eventRepository = repositoryHost.getEventRepository(databaseService);
  const categoryRepository =
    repositoryHost.getCategoryRepository(databaseService);
  const registrationRepository =
    repositoryHost.getRegistrationRepository(databaseService);
  const participantRepository =
    repositoryHost.getParticipantRepository(databaseService);
  const schoolRepository = repositoryHost.getSchoolRepository(databaseService);
  const schoolTypeRepository =
    repositoryHost.getSchoolTypeRepository(databaseService);

  return {
    serviceHost,
    repositoryHost,
    databaseService,
    loggerService,
    rateLimitService,
    tokenVerifier,
    participantDirectory,
    eventRepository,
    categoryRepository,
    registrationRepository,
    participantRepository,
    schoolRepository,
    schoolTypeRepository,
  };
}
