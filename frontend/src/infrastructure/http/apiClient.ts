import axios, { AxiosError, type AxiosInstance } from "axios";
import type { TokenProvider } from "@/core/ports";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface ApiClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  del<T>(path: string): Promise<T>;
  /** Wire the auth token source (bridged from the Logto SDK at runtime). */
  setTokenProvider(provider: TokenProvider): void;
}

/** Normalizes an axios failure into our domain-level {@link ApiError}. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof AxiosError) {
    const status = error.response?.status ?? 0;
    const data = error.response?.data as { message?: string } | undefined;
    return new ApiError(status, data?.message ?? error.message);
  }
  return new ApiError(0, error instanceof Error ? error.message : "Request failed");
}

export function createApiClient(baseUrl = "/api"): ApiClient {
  let tokenProvider: TokenProvider = async () => undefined;

  const http: AxiosInstance = axios.create({ baseURL: baseUrl });

  // Attach the bearer token (resolved lazily from the Logto SDK) per request.
  http.interceptors.request.use(async (config) => {
    const token = await tokenProvider();
    if (token) config.headers.set("Authorization", `Bearer ${token}`);
    return config;
  });

  async function request<T>(
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: unknown,
  ): Promise<T> {
    try {
      const response = await http.request<T>({ method, url: path, data: body });
      // 204 No Content carries no body — mirror the void-returning endpoints.
      if (response.status === 204) return undefined as T;
      return response.data;
    } catch (error) {
      throw toApiError(error);
    }
  }

  return {
    get: (path) => request("get", path),
    post: (path, body) => request("post", path, body),
    put: (path, body) => request("put", path, body),
    patch: (path, body) => request("patch", path, body),
    del: (path) => request("delete", path),
    setTokenProvider: (provider) => {
      tokenProvider = provider;
    },
  };
}
