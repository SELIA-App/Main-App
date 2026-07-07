import { useEffect } from "react";
import { LogtoProvider, useLogto } from "@logto/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { env } from "@/config/env";
import { logtoConfig } from "@/infrastructure/auth/logtoConfig";
import { apiClient } from "@/services/container";
import { queryClient } from "@/services/queryClient";
import { router } from "@/ui/router";
import { Toaster } from "@/ui/components/ui/sonner";
import { TooltipProvider } from "@/ui/components/ui/tooltip";

/** Bridges the Logto SDK's token into the framework-agnostic API client. */
function AuthBridge() {
  const { getAccessToken, isAuthenticated } = useLogto();

  useEffect(() => {
    apiClient.setTokenProvider(async () => {
      if (!isAuthenticated) return undefined;
      try {
        return await getAccessToken(env.apiResource);
      } catch {
        return undefined;
      }
    });
  }, [getAccessToken, isAuthenticated]);

  return null;
}

export default function App() {
  return (
    <LogtoProvider config={logtoConfig}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AuthBridge />
          <RouterProvider router={router} />
          <Toaster position="top-right" richColors />
        </TooltipProvider>
      </QueryClientProvider>
    </LogtoProvider>
  );
}
