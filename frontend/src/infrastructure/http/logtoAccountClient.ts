import axios, { AxiosError, type AxiosInstance } from "axios";
import type { TokenProvider } from "@/core/ports";
import { ApiError } from "./apiClient";
import { reportSessionExpired } from "@/infrastructure/auth/sessionExpiry";

/** Normalizes an axios failure into our domain-level {@link ApiError}. */
function toApiError(error: unknown): ApiError {
  if (error instanceof AxiosError) {
    const status = error.response?.status ?? 0;
    const data = error.response?.data as { message?: string } | undefined;
    return new ApiError(status, data?.message ?? error.message);
  }
  return new ApiError(
    0,
    error instanceof Error ? error.message : "Request failed",
  );
}

/**
 * Talks to **Logto directly** (not the registration backend): the Account API
 * (`/api/my-account`, `/api/verifications/*`) and the unauthenticated
 * well-known config endpoints live on the Logto origin. Sensitive Account API
 * calls also need a per-request `logto-verification-id` header, so this client
 * exposes header overrides that the shared {@link ApiClient} deliberately does
 * not.
 *
 * Its bearer token is the **opaque OP access token** (`getAccessToken()` with no
 * resource) — distinct from the registration API-resource token used elsewhere.
 */
export interface LogtoAccountClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown, headers?: Record<string, string>): Promise<T>;
  patch<T>(path: string, body?: unknown, headers?: Record<string, string>): Promise<T>;
  del(path: string, headers?: Record<string, string>): Promise<void>;
  /** Wire the auth token source (bridged from the Logto SDK at runtime). */
  setTokenProvider(provider: TokenProvider): void;
}

export function createLogtoAccountClient(baseUrl: string): LogtoAccountClient {
  let tokenProvider: TokenProvider = async () => undefined;

  const http: AxiosInstance = axios.create({ baseURL: baseUrl });

  // Attach the bearer token (resolved lazily from the Logto SDK) per request.
  // Well-known endpoints ignore it; the Account API requires it.
  http.interceptors.request.use(async (config) => {
    const token = await tokenProvider();
    if (token) config.headers.set("Authorization", `Bearer ${token}`);
    return config;
  });

  async function request<T>(
    method: "get" | "post" | "patch" | "delete",
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ): Promise<T> {
    try {
      const response = await http.request<T>({ method, url: path, data: body, headers });
      if (response.status === 204) return undefined as T;
      return response.data;
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.status === 401) reportSessionExpired();
      throw apiError;
    }
  }

  return {
    get: (path) => request("get", path),
    post: (path, body, headers) => request("post", path, body, headers),
    patch: (path, body, headers) => request("patch", path, body, headers),
    del: (path, headers) => request<void>("delete", path, undefined, headers),
    setTokenProvider: (provider) => {
      tokenProvider = provider;
    },
  };
}
