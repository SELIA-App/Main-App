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
 * Optional authentication, applied once for the whole API. If the request
 * carries a valid Logto bearer token, the resolved {@link Principal} is exposed
 * on the context; otherwise the request continues anonymously (an invalid token
 * is logged at debug and treated as absent). It never rejects on its own — the
 * {@link createAuthGate default-deny gate} decides which routes may proceed
 * without a principal. Stateless: no session lookup.
 */
export function createAuthentication(dependencies: Dependencies) {
  const { tokenVerifier, loggerService } = dependencies;

  return createMiddleware<AppEnv>(async (c, next) => {
    const token = getBearerToken(c.req.header("authorization"));
    if (token) {
      try {
        c.set("principal", await tokenVerifier.verify(token));
      } catch (error) {
        loggerService.debug({
          message: "Access token verification failed",
          requestId: c.get("requestContext")?.requestId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return next();
  });
}

/**
 * The explicit public allowlist: the ONLY routes reachable without a valid
 * token. Everything else is denied by default (see {@link createAuthGate}), so
 * a newly-added route is protected unless it is deliberately listed here.
 * Paths are matched relative to the API mount (i.e. without the `/api` prefix).
 */
const PUBLIC_ROUTES: { method: string; path: RegExp }[] = [
  { method: "GET", path: /^\/health$/ },
  { method: "GET", path: /^\/invoice\/company\-details\/\d+$/ },
  { method: "GET", path: /^\/openapi\.json$/ },
  { method: "GET", path: /^\/docs$/ },
  // Public catalog + reference data used by the (unauthenticated) register flow.
  { method: "GET", path: /^\/events$/ },
  { method: "GET", path: /^\/events\/[^/]+$/ },
  { method: "GET", path: /^\/events\/[^/]+\/categories$/ },
  { method: "GET", path: /^\/events\/[^/]+\/transport-options$/ },
  { method: "GET", path: /^\/events\/[^/]+\/statistics$/ },
  { method: "OPTIONS", path: /^\/events\/[^/]+\/statistics$/ },
  { method: "GET", path: /^\/categories\/[^/]+\/subcategories$/ },
  { method: "GET", path: /^\/schools$/ },
  { method: "GET", path: /^\/schools\/cities$/ },
  { method: "GET", path: /^\/event-types$/ },
  { method: "GET", path: /^\/event-types\/[^/]+\/categories$/ },
];

function isPublicRoute(method: string, path: string): boolean {
  return PUBLIC_ROUTES.some(
    (route) => route.method === method && route.path.test(path),
  );
}

/**
 * Default-deny gate, applied once after {@link createAuthentication}. Public
 * routes (the allowlist above) pass through; every other route requires an
 * authenticated principal, returning 401 if none was resolved. Scope/role
 * checks are layered on top per route via {@link requireScopes}/
 * {@link requireUser} — the gate only guarantees "authenticated by default".
 */
export function createAuthGate() {
  return createMiddleware<AppEnv>(async (c, next) => {
    const path = c.req.path.replace(/^\/api(?=\/|$)/, "") || "/";
    if (isPublicRoute(c.req.method, path)) {
      return next();
    }
    if (!c.get("principal")) {
      return c.json({ message: "Unauthorized" }, 401);
    }
    return next();
  });
}

/**
 * Requires a USER principal (a logged-in human), not a service (M2M) token.
 * Used for self-service actions like registering yourself. No scope needed —
 * any authenticated user qualifies. Runs after the global authentication/gate.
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
 * Authorizes a request against ANY ONE of the given scopes (`requireScopes` is
 * all-of; this is one-of). Needed where several roles legitimately read the same
 * resource — e.g. the accommodation participant projection, which the admin,
 * hotel, bus and admissioner views all render with different columns.
 *
 * Prefer `requireScopes` for writes: a route that any of four roles may *change*
 * usually wants its own narrower scope instead.
 */
export function requireAnyScope(...allowed: string[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const principal = c.get("principal");

    if (!principal) {
      return c.json({ message: "Unauthorized" }, 401);
    }

    if (!allowed.some((scope) => principal.scopes.includes(scope))) {
      return c.json({ message: "Forbidden" }, 403);
    }

    return next();
  });
}

/**
 * Authorizes a request against required scopes. Runs after the global
 * authentication/gate. Returns 401 if unauthenticated, 403 if the principal
 * lacks any required scope.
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
