import { createMiddleware } from "hono/factory";
import {
  principalHasScopes,
  type LoggerService,
  type TokenVerifier,
} from "../../core";
import type { AppEnv } from "../types";

interface Dependencies {
  tokenVerifier: TokenVerifier;
  loggerService: LoggerService;
}

function getBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token.trim();
}

/**
 * Authenticates a request by validating its Logto bearer token and exposing a
 * typed {@link Principal} on the context. Rejects missing/invalid/expired
 * tokens with 401. Stateless — no session lookup.
 */
export function createAuthMiddleware(dependencies: Dependencies) {
  const { tokenVerifier, loggerService } = dependencies;

  return createMiddleware<AppEnv>(async (c, next) => {
    const token = getBearerToken(c.req.header("authorization"));

    if (!token) {
      return c.json({ message: "Unauthorized" }, 401);
    }

    try {
      const principal = await tokenVerifier.verify(token);
      c.set("principal", principal);
    } catch (error) {
      loggerService.debug({
        message: "Access token verification failed",
        requestId: c.get("requestContext")?.requestId,
        error: error instanceof Error ? error.message : String(error),
      });
      return c.json({ message: "Unauthorized" }, 401);
    }

    return next();
  });
}

/**
 * Requires a USER principal (a logged-in human), not a service (M2M) token.
 * Used for self-service actions like registering yourself. No scope needed —
 * any authenticated user qualifies. Must run after {@link createAuthMiddleware}.
 */
export function requireUser() {
  return createMiddleware<AppEnv>(async (c, next) => {
    const principal = c.get("principal");
    if (!principal) {
      return c.json({ message: "Unauthorized" }, 401);
    }
    if (principal.type !== "user") {
      return c.json({ message: "Forbidden" }, 403);
    }
    return next();
  });
}

/**
 * Authorizes a request against required scopes. Must run after
 * {@link createAuthMiddleware}. Returns 401 if unauthenticated, 403 if the
 * principal lacks any required scope.
 */
export function requireScopes(...required: string[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const principal = c.get("principal");

    if (!principal) {
      return c.json({ message: "Unauthorized" }, 401);
    }

    if (!principalHasScopes(principal, required)) {
      return c.json({ message: "Forbidden" }, 403);
    }

    return next();
  });
}
