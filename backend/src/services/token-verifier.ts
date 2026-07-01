import type { TokenVerifier } from "../core";
import { env } from "../config/env";
import { createLogtoTokenVerifier } from "../infrastructure/auth/logto-token-verifier";

export const tokenVerifier: TokenVerifier = createLogtoTokenVerifier({
  endpoint: env.LOGTO_ENDPOINT,
  apiResource: env.LOGTO_API_RESOURCE,
  issuer: env.LOGTO_ISSUER,
});
