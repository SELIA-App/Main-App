import {
  createRemoteJWKSet,
  errors as joseErrors,
  jwtVerify,
  type JWTPayload,
} from "jose";
import {
  TokenVerificationError,
  type Principal,
  type TokenVerifier,
} from "../../core";

export interface LogtoTokenVerifierConfig {
  /** Logto endpoint the backend reaches for JWKS, e.g. https://your-tenant.logto.app */
  endpoint: string;
  /** The registration API resource indicator (expected `aud`). */
  apiResource: string;
  /**
   * Expected token issuer. Defaults to `${endpoint}/oidc`. Override when the
   * reachable endpoint differs from the public issuer (split-horizon in Docker).
   */
  issuer?: string;
}

function normalizeEndpoint(endpoint: string): string {
  return endpoint.replace(/\/+$/, "");
}

function extractScopes(payload: JWTPayload): string[] {
  const scope = payload["scope"];
  if (typeof scope === "string") {
    return scope.split(" ").filter(Boolean);
  }
  if (Array.isArray(scope)) {
    return scope.filter((s): s is string => typeof s === "string");
  }
  return [];
}

/**
 * Stateless Logto resource-server verifier. Validates issuer, audience, expiry,
 * and signature (via Logto's JWKS). Holds no session state. Keys are fetched
 * lazily and cached/rotated by jose's remote JWK set.
 */
export function createLogtoTokenVerifier(
  config: LogtoTokenVerifierConfig,
): TokenVerifier {
  const endpoint = normalizeEndpoint(config.endpoint);
  const issuer = config.issuer ?? `${endpoint}/oidc`;
  const jwks = createRemoteJWKSet(new URL(`${endpoint}/oidc/jwks`));

  return {
    async verify(token: string): Promise<Principal> {
      if (!token) {
        throw new TokenVerificationError("Empty access token");
      }

      let payload: JWTPayload;
      try {
        ({ payload } = await jwtVerify(token, jwks, {
          issuer,
          audience: config.apiResource,
        }));
      } catch (error) {
        if (error instanceof joseErrors.JOSEError) {
          throw new TokenVerificationError(
            `Access token rejected: ${error.code}`,
            error,
          );
        }
        throw new TokenVerificationError("Access token rejected", error);
      }

      if (!payload.sub) {
        throw new TokenVerificationError("Access token has no subject");
      }

      const clientId =
        typeof payload["client_id"] === "string"
          ? payload["client_id"]
          : undefined;

      // In the OAuth2 client-credentials grant (M2M), the token's subject is the
      // client itself, so `sub === client_id`. In the authorization-code grant
      // (a user), the subject is the user id, distinct from the client.
      const type = clientId && clientId === payload.sub ? "service" : "user";

      return {
        type,
        subject: payload.sub,
        scopes: extractScopes(payload),
        clientId,
      };
    },
  };
}
