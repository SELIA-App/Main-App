import { STAFF_PERMISSIONS } from "@/core/entities/staff-permissions";
import { UserScope, type LogtoConfig } from "@logto/react";
import { env } from "@/config/env";

// Permissions this SPA requests on the registration API resource: every staff
// permission (`backend/src/core/permissions.ts`, without the M2M `service:*`).
// The actual grant is governed by the user's Logto role.
export const API_SCOPES = [...STAFF_PERMISSIONS];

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
