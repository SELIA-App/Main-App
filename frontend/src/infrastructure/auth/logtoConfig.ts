import { UserScope, type LogtoConfig } from "@logto/react";
import { env } from "@/config/env";

// Scopes this SPA requests on the registration API resource. The actual grant
// is governed by the user's Logto role.
export const API_SCOPES = [
  "read:registrations",
  "manage:events",
  "delete:events",
  "manage:registrations",
  "read:scores",
  "manage:scores",
  "manage:turn-in",
  // Accommodation & logistics module. Requested for every session; whether a
  // given operator actually receives them is still decided by their Logto role,
  // which is what the module's nav and controls gate on.
  "manage:accommodation",
  "manage:accommodation:rooms",
  "manage:boarding",
  "manage:arrivals",
  // Audit trail (`GET /audit-log`) — the admin console's Дневник на действията.
  "read:audit",
];

export const logtoConfig: LogtoConfig = {
  endpoint: env.logtoEndpoint,
  appId: env.logtoAppId,
  resources: [env.apiResource],
  // `Identities` lets the SPA read/link/unlink social identities via the
  // Account API (the "linked accounts" section). `Phone` is requested so email
  // *or* SMS can serve as the identity-verification step linking requires.
  scopes: [
    UserScope.Profile,
    UserScope.CustomData,
    UserScope.Email,
    UserScope.Phone,
    UserScope.Identities,
    ...API_SCOPES,
  ],
};
