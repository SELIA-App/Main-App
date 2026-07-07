import { UserScope, type LogtoConfig } from "@logto/react";
import { env } from "@/config/env";

// Scopes this SPA requests on the registration API resource. The actual grant
// is governed by the user's Logto role.
export const API_SCOPES = [
  "read:registrations",
  "write:registrations",
  "manage:events",
  "manage:registrations",
  "read:scores",
  "manage:scores",
];

export const logtoConfig: LogtoConfig = {
  endpoint: env.logtoEndpoint,
  appId: env.logtoAppId,
  resources: [env.apiResource],
  scopes: [UserScope.Profile, UserScope.Email, ...API_SCOPES],
};
