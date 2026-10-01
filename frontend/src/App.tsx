import { useEffect } from 'react';
import { LogtoProvider, useLogto } from '@logto/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { env } from '@/config/env';
import { logtoConfig } from '@/infrastructure/auth/logtoConfig';
import { setApiTokenProvider } from '@/infrastructure/http/apiClient';
import { identifyUser } from '@/infrastructure/analytics/posthog';
import { logtoAccountClient } from '@/services/container';
import { queryClient } from '@/services/queryClient';
import { router } from '@/ui/router';
import { OfflineOverlay } from '@/ui/components/OfflineOverlay';
import { Toaster } from '@/ui/components/ui/sonner';
import { TooltipProvider } from '@/ui/components/ui/tooltip';
import { useAuth } from './ui/hooks/useAuth';

/** Bridges the Logto SDK's token into the framework-agnostic API client. */
function AuthBridge() {
  const { getAccessToken, getIdTokenClaims, isAuthenticated, isLoading } =
    useLogto();

  // Link PostHog sessions/errors to the Logto user (no-op when disabled).
  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      identifyUser(undefined);
      return;
    }
    getIdTokenClaims()
      .then((claims) => identifyUser(claims?.sub))
      .catch(() => {});
  }, [getIdTokenClaims, isAuthenticated, isLoading]);

  useEffect(() => {
    setApiTokenProvider(async () => {
      if (!isAuthenticated) return undefined;
      try {
        return await getAccessToken(env.apiResource);
      } catch {
        return undefined;
      }
    });
    // Account API tokens carry no resource — they're minted for Logto's own
    // OP (userinfo/account), distinct from the registration API resource above.
    logtoAccountClient.setTokenProvider(async () => {
      if (!isAuthenticated) return undefined;
      try {
        return await getAccessToken();
      } catch {
        return undefined;
      }
    });
  }, [getAccessToken, isAuthenticated]);

  return null;
}

function RouterWrapper() {
  const auth = useAuth();
  return <RouterProvider router={router} context={{ auth }} />;
}

export default function App() {
  return (
    <LogtoProvider config={logtoConfig}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AuthBridge />
          <RouterWrapper />
          <OfflineOverlay />
          <Toaster position='top-right' richColors />
        </TooltipProvider>
      </QueryClientProvider>
    </LogtoProvider>
  );
}
