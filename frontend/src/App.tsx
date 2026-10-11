import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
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
import { AuthReadinessContext } from './ui/hooks/authReadiness';

/** Bridges the Logto SDK's token into the framework-agnostic API client. */
function AuthBridge({ children }: { children: ReactNode }) {
  const { getAccessToken, getIdTokenClaims, getRefreshToken, isAuthenticated, isLoading } =
    useLogto();
  const [initialAuthReady, setInitialAuthReady] = useState(false);
  const [hasRefreshToken, setHasRefreshToken] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isLoading) setInitialAuthReady(true);
  }, [isLoading]);

  useEffect(() => {
    if (!initialAuthReady || !isAuthenticated) return;
    let active = true;
    // Logto's isAuthenticated only checks for an ID token. A stale ID token
    // without a refresh token cannot produce the API-resource token needed by
    // /api/me, and would otherwise result in a misleading 401 after login.
    getRefreshToken().then((token) => {
      if (active) setHasRefreshToken(Boolean(token));
    });
    return () => {
      active = false;
    };
  }, [getRefreshToken, initialAuthReady, isAuthenticated]);

  // Link PostHog sessions/errors to the Logto user (no-op when disabled).
  useEffect(() => {
    if (!initialAuthReady) return;
    if (!isAuthenticated) {
      identifyUser(undefined);
      return;
    }
    getIdTokenClaims()
      .then((claims) => identifyUser(claims?.sub))
      .catch(() => {});
  }, [getIdTokenClaims, isAuthenticated, initialAuthReady]);

  // Install the token source before route queries (including /api/me) start.
  // A passive effect here races with the first authenticated query after login.
  useLayoutEffect(() => {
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

  return (
    <AuthReadinessContext.Provider value={{ initialReady: initialAuthReady, hasRefreshToken }}>
      {children}
    </AuthReadinessContext.Provider>
  );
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
          <AuthBridge>
            <RouterWrapper />
          </AuthBridge>
          <OfflineOverlay />
          <Toaster position='top-right' richColors />
        </TooltipProvider>
      </QueryClientProvider>
    </LogtoProvider>
  );
}
