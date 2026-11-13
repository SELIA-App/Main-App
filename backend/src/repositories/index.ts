import type { DatabaseService, RepositoryHost } from "../core";
import { getCategoryRepository } from "./category-repository";
import { getEventRepository } from "./event-repository";
import { getEventTypeRepository } from "./event-type-repository";
import { getParticipantRepository } from "./participant-repository";
import { getParticipationRepository } from "./participation-repository";
import { getRegistrationRepository } from "./registration-repository";
import { getSchoolRepository } from "./school-repository";
import { getSubcategoryRepository } from "./subcategory-repository";
import { getCategoryLabelRepository } from "./category-label-repository";
import { getScoreRepository } from "./score-repository";
import { getCriterionRepository } from "./criterion-repository";
import { getPhaseRepository } from "./phase-repository";
import { getEventScoringConfigRepository } from "./event-scoring-config-repository";
import { getJuryAssignmentRepository } from "./jury-assignment-repository";
import { getParticipantGroupRepository } from "./participant-group-repository";
import {
  getBusAssignmentRepository,
  getBusRepository,
  getEventHotelRepository,
  getGroupPlacementRepository,
  getHotelRepository,
  getParticipantLogisticsRepository,
  getParticipantPaymentRepository,
  getPlacementRunRepository,
  getRoomAssignmentRepository,
  getRoomRepository,
  getTransportOptionGroupRepository,
  getTravelGroupOverrideRepository,
  getTravelGroupRepository,
} from "./accommodation-repository";
import { getAuditLogRepository } from "./audit-log-repository";
import {
  getScheduleEntryChangeRepository,
  getScheduleEntryOwnerRepository,
  getScheduleEntryRepository,
  getScheduleLocationRepository,
  getScheduleRepository,
} from "./schedule-repository";
import { getEventTeamRepository } from "./event-team-repository";
import {
  getWorkDeclarationRepository,
  getWorkDeclarationSignatureRepository,
} from "./work-declaration-repository";

export const repositoryHost: RepositoryHost = {
  getEventTypeRepository(databaseService: DatabaseService) {
    return getEventTypeRepository(databaseService);
  },
  getEventRepository(databaseService: DatabaseService) {
    return getEventRepository(databaseService);
  },
  getCategoryRepository(databaseService: DatabaseService) {
    return getCategoryRepository(databaseService);
  },
  getSubcategoryRepository(databaseService: DatabaseService) {
    return getSubcategoryRepository(databaseService);
  },
  getCategoryLabelRepository(databaseService: DatabaseService) {
    return getCategoryLabelRepository(databaseService);
  },
  getRegistrationRepository(databaseService: DatabaseService) {
    return getRegistrationRepository(databaseService);
  },
  getParticipationRepository(databaseService: DatabaseService) {
    return getParticipationRepository(databaseService);
  },
  getParticipantRepository(databaseService: DatabaseService) {
    return getParticipantRepository(databaseService);
  },
  getSchoolRepository(databaseService: DatabaseService) {
    return getSchoolRepository(databaseService);
  },
  getScoreRepository(databaseService: DatabaseService) {
    return getScoreRepository(databaseService);
  },
  getCriterionRepository(databaseService: DatabaseService) {
    return getCriterionRepository(databaseService);
  },
  getPhaseRepository(databaseService: DatabaseService) {
    return getPhaseRepository(databaseService);
  },
  getEventScoringConfigRepository(databaseService: DatabaseService) {
    return getEventScoringConfigRepository(databaseService);
  },
  getJuryAssignmentRepository(databaseService: DatabaseService) {
    return getJuryAssignmentRepository(databaseService);
  },
  getParticipantGroupRepository(databaseService: DatabaseService) {
    return getParticipantGroupRepository(databaseService);
  },
  getHotelRepository(databaseService: DatabaseService) {
    return getHotelRepository(databaseService);
  },
  getEventHotelRepository(databaseService: DatabaseService) {
    return getEventHotelRepository(databaseService);
  },
  getRoomRepository(databaseService: DatabaseService) {
    return getRoomRepository(databaseService);
  },
  getRoomAssignmentRepository(databaseService: DatabaseService) {
    return getRoomAssignmentRepository(databaseService);
  },
  getTravelGroupRepository(databaseService: DatabaseService) {
    return getTravelGroupRepository(databaseService);
  },
  getTravelGroupOverrideRepository(databaseService: DatabaseService) {
    return getTravelGroupOverrideRepository(databaseService);
  },
  getGroupPlacementRepository(databaseService: DatabaseService) {
    return getGroupPlacementRepository(databaseService);
  },
  getPlacementRunRepository(databaseService: DatabaseService) {
    return getPlacementRunRepository(databaseService);
  },
  getBusRepository(databaseService: DatabaseService) {
    return getBusRepository(databaseService);
  },
  getBusAssignmentRepository(databaseService: DatabaseService) {
    return getBusAssignmentRepository(databaseService);
  },
  getTransportOptionGroupRepository(databaseService: DatabaseService) {
    return getTransportOptionGroupRepository(databaseService);
  },
  getParticipantLogisticsRepository(databaseService: DatabaseService) {
    return getParticipantLogisticsRepository(databaseService);
  },
  getParticipantPaymentRepository(databaseService: DatabaseService) {
    return getParticipantPaymentRepository(databaseService);
  },
  getScheduleRepository(databaseService: DatabaseService) {
    return getScheduleRepository(databaseService);
  },
  getScheduleLocationRepository(databaseService: DatabaseService) {
    return getScheduleLocationRepository(databaseService);
  },
  getScheduleEntryRepository(databaseService: DatabaseService) {
    return getScheduleEntryRepository(databaseService);
  },
  getScheduleEntryOwnerRepository(databaseService: DatabaseService) {
    return getScheduleEntryOwnerRepository(databaseService);
  },
  getScheduleEntryChangeRepository(databaseService: DatabaseService) {
    return getScheduleEntryChangeRepository(databaseService);
  },
  getEventTeamRepository(databaseService: DatabaseService) {
    return getEventTeamRepository(databaseService);
  },
  getWorkDeclarationRepository(databaseService: DatabaseService) {
    return getWorkDeclarationRepository(databaseService);
  },
  getWorkDeclarationSignatureRepository(databaseService: DatabaseService) {
    return getWorkDeclarationSignatureRepository(databaseService);
  },
  getAuditLogRepository(databaseService: DatabaseService) {
    return getAuditLogRepository(databaseService);
  },
};
