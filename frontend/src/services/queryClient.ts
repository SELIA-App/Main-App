import { QueryClient } from "@tanstack/react-query";
import { SessionExpiredError } from "@/infrastructure/auth/sessionExpiry";
import { ApiError } from "@/infrastructure/http/apiClient";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) =>
        failureCount < 1 &&
        !(error instanceof SessionExpiredError) &&
        !(error instanceof ApiError && error.status === 401),
      refetchOnWindowFocus: false,
    },
  },
});
