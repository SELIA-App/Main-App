import type { CategoryRepository } from "../repositories/category-repository";
import type { CriterionRepository } from "../repositories/criterion-repository";
import type { EventRepository } from "../repositories/event-repository";
import type { EventScoringConfigRepository } from "../repositories/event-scoring-config-repository";
import type { EventTypeRepository } from "../repositories/event-type-repository";
import type { JuryAssignmentRepository } from "../repositories/jury-assignment-repository";
import type { ParticipantGroupRepository } from "../repositories/participant-group-repository";
import type { ParticipantRepository } from "../repositories/participant-repository";
import type { PhaseRepository } from "../repositories/phase-repository";
import type { ParticipationRepository } from "../repositories/participation-repository";
import type { RegistrationRepository } from "../repositories/registration-repository";
import type { SchoolRepository } from "../repositories/school-repository";
import type { ScoreRepository } from "../repositories/score-repository";
import type { SubcategoryRepository } from "../repositories/subcategory-repository";
import type { CategoryLabelRepository } from "../repositories/category-label-repository";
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
} from "../repositories/accommodation-repository";
import type {
  ScheduleEntryChangeRepository,
  ScheduleEntryOwnerRepository,
  ScheduleEntryRepository,
  ScheduleLocationRepository,
  ScheduleRepository,
} from "../repositories/schedule-repository";
import type { EventTeamRepository } from "../repositories/event-team-repository";
import type {
  WorkDeclarationRepository,
  WorkDeclarationSignatureRepository,
} from "../repositories/work-declaration-repository";
import type { TransactionOptions } from "./database-service";

/**
 * The full set of repositories, all bound to the SAME transaction. A use case
 * that must write several rows atomically receives one of these (via
 * {@link UnitOfWork.run}) instead of individually-injected repositories.
 *
 * Every use case's own `Dependencies` shape is a structural subset of this, so
 * an existing use case can be called with a scope unchanged — the transaction
 * is an orchestration concern the use case need not know about.
 */
export interface TransactionScope {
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
  // Accommodation & logistics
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
  // Schedule
  scheduleRepository: ScheduleRepository;
  scheduleLocationRepository: ScheduleLocationRepository;
  scheduleEntryRepository: ScheduleEntryRepository;
  scheduleEntryOwnerRepository: ScheduleEntryOwnerRepository;
  scheduleEntryChangeRepository: ScheduleEntryChangeRepository;
  eventTeamRepository: EventTeamRepository;
  // Work declarations
  workDeclarationRepository: WorkDeclarationRepository;
  workDeclarationSignatureRepository: WorkDeclarationSignatureRepository;
}

/**
 * Atomic unit of work. `run` executes `work` inside a single transaction with
 * a transaction-bound {@link TransactionScope}; everything commits together or
 * rolls back together (including on a thrown error). With
 * `isolationLevel: "serializable"` the work is also retried a few times on
 * serialization failures, so read-then-write invariants (e.g. an examiner cap)
 * hold under concurrency.
 */
export interface UnitOfWork {
  run<T>(
    work: (scope: TransactionScope) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T>;
}
