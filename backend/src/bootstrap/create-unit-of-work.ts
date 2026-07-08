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
      registrationRepository: repositoryHost.getRegistrationRepository(tx),
      participantRepository: repositoryHost.getParticipantRepository(tx),
      schoolRepository: repositoryHost.getSchoolRepository(tx),
      schoolTypeRepository: repositoryHost.getSchoolTypeRepository(tx),
      scoreRepository: repositoryHost.getScoreRepository(tx),
      criterionRepository: repositoryHost.getCriterionRepository(tx),
      phaseRepository: repositoryHost.getPhaseRepository(tx),
      eventScoringConfigRepository:
        repositoryHost.getEventScoringConfigRepository(tx),
      juryAssignmentRepository: repositoryHost.getJuryAssignmentRepository(tx),
      participantGroupRepository:
        repositoryHost.getParticipantGroupRepository(tx),
    };
  }

  return {
    run(work, options) {
      return databaseService.transaction((tx) => work(scopeFor(tx)), options);
    },
  };
}
