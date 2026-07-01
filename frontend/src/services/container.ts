import { createApiClient } from "@/infrastructure/http/apiClient";
import {
  createEventGateway,
  createMeGateway,
  createRegistrationGateway,
  createSchoolGateway,
} from "@/infrastructure/http/gateways";

// Composition root: single API client + gateway instances shared across hooks.
export const apiClient = createApiClient("/api");

export const gateways = {
  events: createEventGateway(apiClient),
  schools: createSchoolGateway(apiClient),
  registrations: createRegistrationGateway(apiClient),
  me: createMeGateway(apiClient),
};
