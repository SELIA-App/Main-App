/**
 * The kind of caller behind a validated access token.
 * - "user": an end user (Logto authorization-code flow).
 * - "service": another microservice (Logto machine-to-machine, added in Phase 4).
 */
export type PrincipalType = "user" | "service";

/**
 * A validated, framework-agnostic caller identity derived from a Logto access
 * token. Downstream authorization decisions are made against this — never
 * against a raw token.
 */
export interface Principal {
  type: PrincipalType;
  /** Logto `sub`: the user id (user tokens) or application id (service tokens). */
  subject: string;
  /** Granted scopes from the token's `scope` claim. */
  scopes: string[];
  /** OAuth client id (`client_id`), when present. */
  clientId?: string;
}

export function principalHasScopes(
  principal: Principal,
  required: readonly string[],
): boolean {
  return required.every((scope) => principal.scopes.includes(scope));
}

/**
 * Thrown when an access token cannot be validated (missing, malformed, expired,
 * wrong issuer/audience, or bad signature). Carries no framework coupling; the
 * HTTP layer maps it to 401.
 */
export class TokenVerificationError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "TokenVerificationError";
  }
}

/**
 * Validates a bearer access token and resolves it to a {@link Principal}.
 * Implementations are stateless (no session store) and validate signature via
 * the identity provider's JWKS. Throws {@link TokenVerificationError} on any
 * invalid token.
 */
export interface TokenVerifier {
  verify(token: string): Promise<Principal>;
}
