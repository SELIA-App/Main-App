import { useCallback } from "react";
import { useLogto } from "@logto/react";

const RETURN_KEY = "postLoginRedirect";

/**
 * Auth wrapper over the Logto SDK that remembers where to return after sign-in.
 * The intended path is stashed (survives the redirect to Logto and back), then
 * read by the callback route.
 */
export function useAuth() {
  const { isAuthenticated, isLoading, signIn, signOut } = useLogto();

  const rememberReturnTo = useCallback((returnTo?: string) => {
    const target =
      returnTo ?? window.location.pathname + window.location.search;
    sessionStorage.setItem(RETURN_KEY, target);
  }, []);

  const login = useCallback(
    (returnTo?: string) => {
      rememberReturnTo(returnTo);
      signIn(`${window.location.origin}/callback`);
    },
    [rememberReturnTo, signIn],
  );

  const register = useCallback(
    (returnTo?: string) => {
      rememberReturnTo(returnTo);
      signIn({
        redirectUri: `${window.location.origin}/callback`,
        firstScreen: "register",
      });
    },
    [rememberReturnTo, signIn],
  );

  const logout = useCallback(
    () => signOut(window.location.origin),
    [signOut],
  );

  return { isAuthenticated, isLoading, login, register, logout };
}

/** Reads and clears the stashed post-login destination. */
export function takePostLoginRedirect(): string {
  const target = sessionStorage.getItem(RETURN_KEY) ?? "/";
  sessionStorage.removeItem(RETURN_KEY);
  return target;
}
