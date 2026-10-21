import { hc } from "hono/client";
import type { ClientResponse } from "hono/client";
import type { ApiType } from "@/generated/api-types";
import type { TokenProvider } from "@/core/ports";
import { reportSessionExpired } from "@/infrastructure/auth/sessionExpiry";

/**
 * Domain-level HTTP failure. Unlike axios, `fetch`/the Hono client does NOT
 * throw on non-2xx — {@link unwrap} inspects the response and raises this so
 * gateways keep their `catch (e) { if (e instanceof ApiError && e.status === …)`
 * behavior unchanged.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly issues?: unknown;

  constructor(status: number, message: string, issues?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.issues = issues;
  }
}

// Bearer token source, bridged from the Logto SDK at runtime (see App.tsx). Read
// lazily per request by the client's `headers` hook.
let tokenProvider: TokenProvider = async () => undefined;

/** Wire the auth token source (bridged from the Logto SDK at runtime). */
export function setApiTokenProvider(provider: TokenProvider): void {
  tokenProvider = provider;
}

/** Resolve the same API-resource token for transports that are not HTTP. */
export function getApiAccessToken(): ReturnType<TokenProvider> {
  return tokenProvider();
}

/**
 * The typed Hono RPC client for the registration API (mounted at `/api`). Route
 * shapes are inferred from the backend's exported `ApiType` (a generated,
 * committed declaration — see `frontend/src/generated/api-types.d.ts`), so calls
 * like `client.events.$get()` are fully type-checked against the server.
 */
export function createApiClient(baseUrl = "/api") {
  return hc<ApiType>(baseUrl, {
    headers: async () => {
      const token = await tokenProvider();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      return headers;
    },
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;

// Extract the success (2xx) JSON body from a Hono client response union, so
// `unwrap` returns exactly the body the route emits on success (204 → undefined).
type SuccessBody<R> = R extends ClientResponse<infer O, infer S, infer F>
  ? S extends 200 | 201
    ? F extends "json"
      ? O
      : undefined
    : S extends 204
      ? undefined
      : never
  : never;

/**
 * Await a Hono client call, throwing {@link ApiError} on any non-2xx response
 * (mirroring the API's `{ message }` error envelope) and otherwise returning the
 * typed success body. `204 No Content` resolves to `undefined`.
 */
export async function unwrap<R extends ClientResponse<unknown, number, string>>(
  call: Promise<R>,
): Promise<SuccessBody<R>> {
  const res = await call;
  if (!res.ok) {
    const error = await toApiError(res);
    if (error.status === 401) reportSessionExpired();
    throw error;
  }
  if (res.status === 204) return undefined as SuccessBody<R>;
  return (await res.json()) as SuccessBody<R>;
}

async function toApiError(res: {
  status: number;
  statusText?: string;
  json: () => Promise<unknown>;
}): Promise<ApiError> {
  let message = res.statusText || "Request failed";
  let issues: unknown;
  try {
    const data = (await res.json()) as { message?: string; issues?: unknown } | undefined;
    if (data?.message) message = data.message;
    if (data?.issues) issues = data.issues;
  } catch {
    // Non-JSON error body — keep the status text.
  }
  return new ApiError(res.status, message, issues);
}
