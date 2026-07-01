import type { DatabaseService, RepositoryHost } from "../core";
import { getCategoryRepository } from "./category-repository";
import { getEventRepository } from "./event-repository";
import { getParticipantRepository } from "./participant-repository";
import { getRegistrationRepository } from "./registration-repository";
import {
  getSchoolRepository,
  getSchoolTypeRepository,
} from "./school-repository";

export const repositoryHost: RepositoryHost = {
  getEventRepository(databaseService: DatabaseService) {
    return getEventRepository(databaseService);
  },
  getCategoryRepository(databaseService: DatabaseService) {
    return getCategoryRepository(databaseService);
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
};
