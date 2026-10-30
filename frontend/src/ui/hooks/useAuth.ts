import { useLogto } from "@logto/react";
import { useCallback, useContext } from "react";
import { rememberPostLoginRedirect } from "@/infrastructure/auth/postLoginRedirect";
import { AuthReadinessContext } from "./authReadiness";

/**
 * Auth wrapper over the Logto SDK that remembers where to return after sign-in.
 * The intended path is stashed (survives the redirect to Logto and back), then
 * read by the callback route.
 */
export function useAuth() {
  const {
    isAuthenticated,
    signIn,
    signOut,
  } = useLogto();
  const { initialReady, hasRefreshToken } = useContext(AuthReadinessContext);
  // The SDK reports an ID-token-only session as authenticated. Without a
  // refresh token it cannot mint the API token, so offer a fresh login instead
  // of requesting /api/me anonymously. Ignore its transient token-call loading.
  const isLoading = !initialReady || (isAuthenticated && hasRefreshToken === null);
  const canUseApi = isAuthenticated && hasRefreshToken === true;

  // Stable, so an effect may depend on it.
  const login = useCallback(
    (returnTo?: string) => {
      rememberPostLoginRedirect(returnTo);
      return signIn(`${window.location.origin}/callback`);
    },
    [signIn],
  );

  const register = (returnTo?: string) => {
    rememberPostLoginRedirect(returnTo);
    return signIn({
      redirectUri: `${window.location.origin}/callback`,
      firstScreen: "register",
    });
  };

  const logout = () => signOut(window.location.origin);

  return { isAuthenticated: canUseApi, isLoading, login, register, logout };
}
