import type {
  DatabaseService,
  RepositoryHost,
  TransactionScope,
  UnitOfWork,
} from "../core";

/**
 * Builds a {@link UnitOfWork} from the database service and the repository host.
 * `run` opens a transaction, rebuilds every repository against the
 * transaction-bound {@link DatabaseService}, and hands that scope to the work —
 * so all repositories share one transaction. Retry-on-serialization-failure is
 * handled inside the database service's `transaction`.
 */
export function createUnitOfWork(
  databaseService: DatabaseService,
  repositoryHost: RepositoryHost,
): UnitOfWork {
  function scopeFor(tx: DatabaseService): TransactionScope {
    return {
      eventTypeRepository: repositoryHost.getEventTypeRepository(tx),
      eventRepository: repositoryHost.getEventRepository(tx),
      categoryRepository: repositoryHost.getCategoryRepository(tx),
      subcategoryRepository: repositoryHost.getSubcategoryRepository(tx),
      categoryLabelRepository: repositoryHost.getCategoryLabelRepository(tx),
      registrationRepository: repositoryHost.getRegistrationRepository(tx),
      participationRepository: repositoryHost.getParticipationRepository(tx),
      participantRepository: repositoryHost.getParticipantRepository(tx),
      schoolRepository: repositoryHost.getSchoolRepository(tx),
      scoreRepository: repositoryHost.getScoreRepository(tx),
      criterionRepository: repositoryHost.getCriterionRepository(tx),
      phaseRepository: repositoryHost.getPhaseRepository(tx),
      eventScoringConfigRepository:
        repositoryHost.getEventScoringConfigRepository(tx),
      juryAssignmentRepository: repositoryHost.getJuryAssignmentRepository(tx),
      participantGroupRepository:
        repositoryHost.getParticipantGroupRepository(tx),
      hotelRepository: repositoryHost.getHotelRepository(tx),
      eventHotelRepository: repositoryHost.getEventHotelRepository(tx),
      roomRepository: repositoryHost.getRoomRepository(tx),
      roomAssignmentRepository: repositoryHost.getRoomAssignmentRepository(tx),
      travelGroupRepository: repositoryHost.getTravelGroupRepository(tx),
      travelGroupOverrideRepository:
        repositoryHost.getTravelGroupOverrideRepository(tx),
      groupPlacementRepository: repositoryHost.getGroupPlacementRepository(tx),
      placementRunRepository: repositoryHost.getPlacementRunRepository(tx),
      busRepository: repositoryHost.getBusRepository(tx),
      busAssignmentRepository: repositoryHost.getBusAssignmentRepository(tx),
      transportOptionGroupRepository:
        repositoryHost.getTransportOptionGroupRepository(tx),
      participantLogisticsRepository:
        repositoryHost.getParticipantLogisticsRepository(tx),
      scheduleRepository: repositoryHost.getScheduleRepository(tx),
      scheduleLocationRepository:
        repositoryHost.getScheduleLocationRepository(tx),
      scheduleEntryRepository: repositoryHost.getScheduleEntryRepository(tx),
      scheduleEntryOwnerRepository:
        repositoryHost.getScheduleEntryOwnerRepository(tx),
      scheduleEntryChangeRepository:
        repositoryHost.getScheduleEntryChangeRepository(tx),
      eventTeamRepository: repositoryHost.getEventTeamRepository(tx),
      workDeclarationRepository: repositoryHost.getWorkDeclarationRepository(tx),
      workDeclarationSignatureRepository:
        repositoryHost.getWorkDeclarationSignatureRepository(tx),
      participantPaymentRepository:
        repositoryHost.getParticipantPaymentRepository(tx),
    };
  }

  return {
    run(work, options) {
      return databaseService.transaction((tx) => work(scopeFor(tx)), options);
    },
  };
}
