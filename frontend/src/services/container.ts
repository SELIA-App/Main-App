import { env } from "@/config/env";
import { createApiClient } from "@/infrastructure/http/apiClient";
import { createLogtoAccountClient } from "@/infrastructure/http/logtoAccountClient";
import {
  createAccommodationGateway,
  createAccountGateway,
  createAuditGateway,
  createLogtoNotificationGateway,
  createEmptyAccountsGateway,
  createCategoryGateway,
  createEventGateway,
  createEventTypeGateway,
  createMeGateway,
  createParticipationsGateway,
  createRegistrationGateway,
  createScheduleGateway,
  createSchoolGateway,
  createScoringAdminGateway,
  createScoringGateway,
  createScoringResultsGateway,
  createProtocolGateway,
  createSystemGateway,
  createTeamGateway,
  createRoleAccountsGateway,
  createWorkDeclarationsGateway,
} from "@/infrastructure/http/gateways";
import { createInvoiceGateway } from "../infrastructure/http/gateways/invoice-gateway";

// Composition root: single typed Hono RPC client + gateway instances shared
// across hooks. (Auth token is bridged via setApiTokenProvider in App.tsx.)
export const apiClient = createApiClient("/api");

// Separate client for Logto's Account API — different origin and token (the OP
// access token rather than the registration API-resource token).
export const logtoAccountClient = createLogtoAccountClient(env.logtoEndpoint);

export const gateways = {
  invoice: createInvoiceGateway(apiClient),
  events: createEventGateway(apiClient),
  eventTypes: createEventTypeGateway(apiClient),
  categories: createCategoryGateway(apiClient),
  schools: createSchoolGateway(apiClient),
  registrations: createRegistrationGateway(apiClient),
  scoring: createScoringGateway(apiClient),
  scoringAdmin: createScoringAdminGateway(apiClient),
  scoringResults: createScoringResultsGateway(apiClient),
  protocols: createProtocolGateway(apiClient),
  me: createMeGateway(apiClient),
  participations: createParticipationsGateway(apiClient),
  account: createAccountGateway(logtoAccountClient),
  accounts: createEmptyAccountsGateway(apiClient),
  accommodation: createAccommodationGateway(apiClient),
  audit: createAuditGateway(apiClient),
  logtoNotifications: createLogtoNotificationGateway(apiClient),
  schedule: createScheduleGateway(apiClient),
  system: createSystemGateway(apiClient),
  team: createTeamGateway(apiClient),
  roleAccounts: createRoleAccountsGateway(apiClient),
  workDeclarations: createWorkDeclarationsGateway(apiClient),
};
