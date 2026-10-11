import { createContext } from "react";

/** Logto's ID token alone is not enough to request a resource API token. */
export const AuthReadinessContext = createContext<{
  initialReady: boolean;
  hasRefreshToken: boolean | null;
}>({ initialReady: false, hasRefreshToken: null });
