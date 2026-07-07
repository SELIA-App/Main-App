import { createApiClient } from "@/infrastructure/http/apiClient";
import {
  createCategoryGateway,
  createEventGateway,
  createEventTypeGateway,
  createMeGateway,
  createRegistrationGateway,
  createSchoolGateway,
  createScoringAdminGateway,
  createScoringGateway,
  createScoringResultsGateway,
} from "@/infrastructure/http/gateways";

// Composition root: single API client + gateway instances shared across hooks.
export const apiClient = createApiClient("/api");

export const gateways = {
  events: createEventGateway(apiClient),
  eventTypes: createEventTypeGateway(apiClient),
  categories: createCategoryGateway(apiClient),
  schools: createSchoolGateway(apiClient),
  registrations: createRegistrationGateway(apiClient),
  scoring: createScoringGateway(apiClient),
  scoringAdmin: createScoringAdminGateway(apiClient),
  scoringResults: createScoringResultsGateway(apiClient),
  me: createMeGateway(apiClient),
};
