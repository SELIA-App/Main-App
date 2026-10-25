/**
 * What went wrong on the sign-in callback, in terms the user can act on.
 *
 * The SDK can only fail in a closed set of ways — `LogtoError` /
 * `LogtoClientError` codes (`@logto/js`, `@logto/client`), a `LogtoRequestError`
 * from Logto's token endpoint, jose's ID-token verification errors, or a
 * network failure. Matched by `name`/`code` rather than `instanceof` so this
 * stays free of the browser SDK.
 */
export type SignInFailure =
  /** The device clock is too far off Logto's to accept the ID token. */
  | "clock"
  /** Logto sent the user back with `?error=` (cancelled, consent denied…). */
  | "cancelled"
  /** The browser no longer holds the sign-in it started (other tab/browser, cleared storage). */
  | "session_lost"
  /** Logto refused the code — already used (page reloaded) or expired. */
  | "code_rejected"
  /** Logto or its keys could not be reached. */
  | "network"
  /** The page is not on HTTPS, so the browser hides the crypto API. */
  | "insecure"
  | "unknown";

const SESSION_LOST_CODES = new Set([
  "sign_in_session.not_found",
  "sign_in_session.invalid",
  "callback_uri_verification.missing_state",
  "callback_uri_verification.state_mismatched",
  "callback_uri_verification.missing_code",
  "callback_uri_verification.redirect_uri_mismatched",
]);

const NETWORK_JOSE_CODES = new Set(["ERR_JWKS_TIMEOUT", "ERR_JWKS_INVALID"]);

interface ErrorLike {
  name?: unknown;
  code?: unknown;
  claim?: unknown;
}

export function classifySignInError(error: unknown): SignInFailure {
  if (!error || typeof error !== "object") return "unknown";
  const { name, code, claim } = error as ErrorLike;

  if (name === "LogtoError" || name === "LogtoClientError") {
    if (code === "id_token.invalid_iat") return "clock";
    if (code === "callback_uri_verification.error_found") return "cancelled";
    if (code === "unexpected_response_error") return "network";
    if (code === "crypto_subtle_unavailable") return "insecure";
    if (typeof code === "string" && SESSION_LOST_CODES.has(code)) return "session_lost";
    return "unknown";
  }
  if (name === "LogtoRequestError") return "code_rejected";

  // jose: `exp` fails when the device clock is over an hour ahead, `nbf`/`iat`
  // when it is behind.
  if (code === "ERR_JWT_EXPIRED") return "clock";
  if (code === "ERR_JWT_CLAIM_VALIDATION_FAILED" && (claim === "nbf" || claim === "iat")) {
    return "clock";
  }
  if (typeof code === "string" && NETWORK_JOSE_CODES.has(code)) return "network";

  // `fetch` rejects with a TypeError when the network is down.
  if (name === "TypeError") return "network";
  return "unknown";
}

/** The SDK's code for the failure, shown in small print for support. */
export function signInErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const { code, name } = error as ErrorLike;
  if (typeof code === "string") return code;
  return typeof name === "string" ? name : null;
}

/**
 * The server's current time, from the `Date` header of the (same-origin) API.
 * `null` when it cannot be read. Accurate to about a second, which is plenty
 * to show a clock that is minutes or hours off.
 */
export async function fetchServerTime(
  fetchFn: typeof fetch = fetch,
): Promise<Date | null> {
  try {
    const sentAt = Date.now();
    const response = await fetchFn("/api/health", { cache: "no-store" });
    const header = response.headers.get("date");
    if (!header) return null;
    const serverMs = Date.parse(header);
    if (Number.isNaN(serverMs)) return null;
    // The header was stamped mid-request; move it to "now".
    return new Date(serverMs + (Date.now() - sentAt) / 2);
  } catch {
    return null;
  }
}
