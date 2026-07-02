import type { DatabaseService, RepositoryHost } from "../core";
import { getCategoryRepository } from "./category-repository";
import { getEventRepository } from "./event-repository";
import { getEventTypeRepository } from "./event-type-repository";
import { getParticipantRepository } from "./participant-repository";
import { getRegistrationRepository } from "./registration-repository";
import {
  getSchoolRepository,
  getSchoolTypeRepository,
} from "./school-repository";
import { getSubcategoryRepository } from "./subcategory-repository";
import { getScoreRepository } from "./score-repository";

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
  getRegistrationRepository(databaseService: DatabaseService) {
    return getRegistrationRepository(databaseService);
  },
  getParticipantRepository(databaseService: DatabaseService) {
    return getParticipantRepository(databaseService);
  },
  getSchoolRepository(databaseService: DatabaseService) {
    return getSchoolRepository(databaseService);
  },
  getSchoolTypeRepository(databaseService: DatabaseService) {
    return getSchoolTypeRepository(databaseService);
  },
  getScoreRepository(databaseService: DatabaseService) {
    return getScoreRepository(databaseService);
  },
};
