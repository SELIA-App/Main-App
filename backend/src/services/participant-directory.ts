import type { ParticipantDirectory } from "../core";
import { env } from "../config/env";
import { createManagementTokenProvider } from "../infrastructure/logto/management-token-provider";
import { createLogtoParticipantDirectory } from "../infrastructure/logto/participant-directory";

const tokenProvider = createManagementTokenProvider({
  endpoint: env.LOGTO_ENDPOINT,
  clientId: env.LOGTO_M2M_CLIENT_ID,
  clientSecret: env.LOGTO_M2M_CLIENT_SECRET,
  resource: env.LOGTO_MANAGEMENT_API_RESOURCE,
});

export const participantDirectory: ParticipantDirectory =
  createLogtoParticipantDirectory({
    endpoint: env.LOGTO_ENDPOINT,
    tokenProvider,
    apiResource: env.LOGTO_API_RESOURCE,
    cacheTtlMs: 60 * 60 * 1000 // 1 hour
  });
