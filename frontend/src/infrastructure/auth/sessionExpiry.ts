import { LogtoClientError, LogtoRequestError } from "@logto/react";

let expired = false;
const listeners = new Set<() => void>();

export class SessionExpiredError extends Error {
  constructor() {
    super("Сесията ви е изтекла. Влезте отново.");
    this.name = "SessionExpiredError";
  }
}

/** A rejected refresh token cannot be repaired by retrying the API request. */
export function isUnrecoverableTokenError(error: unknown): boolean {
  if (error instanceof LogtoClientError) {
    return error.code === "not_authenticated";
  }
  if (error instanceof LogtoRequestError) {
    return (
      error.code === "invalid_grant" ||
      error.code === "oidc.invalid_grant" ||
      error.code === "invalid_token" ||
      error.code === "oidc.invalid_token" ||
      error.cause?.status === 401
    );
  }
  return false;
}

export function reportSessionExpired(): void {
  if (expired) return;
  expired = true;
  listeners.forEach((listener) => listener());
}

/** Clear the latched failure after Logto completes a fresh sign-in. */
export function clearSessionExpired(): void {
  if (!expired) return;
  expired = false;
  listeners.forEach((listener) => listener());
}

export function subscribeSessionExpiry(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSessionExpired(): boolean {
  return expired;
}
