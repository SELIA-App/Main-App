import { useLogto } from "@logto/react";
import { useContext } from "react";
import { AuthReadinessContext } from "./authReadiness";

const RETURN_KEY = "postLoginRedirect";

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

  const rememberReturnTo = (returnTo?: string) => {
    const target =
      returnTo ?? window.location.pathname + window.location.search;
    sessionStorage.setItem(RETURN_KEY, target);
  };

  const login = (returnTo?: string) => {
    rememberReturnTo(returnTo);
    signIn(`${window.location.origin}/callback`);
  };

  const register = (returnTo?: string) => {
    rememberReturnTo(returnTo);
    signIn({
      redirectUri: `${window.location.origin}/callback`,
      firstScreen: "register",
    });
  };

  const logout = () => signOut(window.location.origin);

  return { isAuthenticated: canUseApi, isLoading, login, register, logout };
}

/** Reads and clears the stashed post-login destination. */
export function takePostLoginRedirect(): string {
  const target = sessionStorage.getItem(RETURN_KEY) ?? "/";
  sessionStorage.removeItem(RETURN_KEY);
  return target;
}
