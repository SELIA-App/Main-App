const RETURN_KEY = "postLoginRedirect";

/**
 * Accept only a path on this application. Besides protecting the redirect,
 * resolving it through URL normalises query strings, hashes and backslashes.
 */
export function safeInternalPath(target: string, origin = window.location.origin): string {
  try {
    if (!target.startsWith("/") || target.startsWith("//")) return "/";

    const resolved = new URL(target, origin);
    if (resolved.origin !== origin) return "/";

    return resolved.pathname + resolved.search + resolved.hash;
  } catch {
    return "/";
  }
}

/** Store the page to restore after the browser returns from Logto. */
export function rememberPostLoginRedirect(returnTo?: string): void {
  const target = safeInternalPath(
    returnTo ?? window.location.pathname + window.location.search + window.location.hash,
  );

  // Storage can be unavailable in restrictive/private browser modes. Login
  // must still work; in that case the callback safely falls back to `/`.
  try {
    sessionStorage.setItem(RETURN_KEY, target);
  } catch {
    // No-op.
  }
}

/** Read the destination without consuming it, used when callback recovery retries. */
export function peekPostLoginRedirect(): string {
  try {
    return safeInternalPath(sessionStorage.getItem(RETURN_KEY) ?? "/");
  } catch {
    return "/";
  }
}

/** Read and clear the destination after authentication completes successfully. */
export function takePostLoginRedirect(): string {
  const target = peekPostLoginRedirect();
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // No-op.
  }
  return target;
}
