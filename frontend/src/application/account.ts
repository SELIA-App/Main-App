import { useQuery } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/**
 * Whether self-service linking is available + which connectors to offer. Served
 * by the backend (same origin) rather than Logto's non-CORS well-known config.
 */
export function useAccountLinking(enabled = true) {
  return useQuery({
    queryKey: qk.accountLinking,
    queryFn: () => gateways.me.getAccountLinking(),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/** The signed-in user's account summary (linked identities, password/email presence). */
export function useAccount(enabled = true) {
  return useQuery({
    queryKey: qk.account,
    queryFn: () => gateways.account.getAccount(),
    enabled,
    retry: false,
  });
}
