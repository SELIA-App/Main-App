import { UserScope, type LogtoConfig } from "@logto/react";
import { env } from "@/config/env";

// Permissions this SPA requests on the registration API resource: every staff
// permission (`backend/src/core/permissions.ts`, without the M2M `service:*`).
// The actual grant is governed by the user's Logto role.
export const API_SCOPES = [
  "events:admin",
  "events:delete",
  "system:admin",
  "accommodation:admin",
  "accommodation:rooms",
  "accommodation:arrivals",
  "logistics:admin",
  "logistics:boarding",
  "scoring:admin",
  "scoring:jury",
  "scoring:coordinator",
  "scoring:turn-in",
  "scoring:certificates",
  "schedule:admin",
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
