import { useQuery } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/**
 * Whether self-service account linking is available for this tenant. Read
 * without auth so the page can render an honest "unavailable" state when the
 * Account API is off or social identities aren't editable.
 */
export function useAccountCenterConfig(enabled = true) {
  return useQuery({
    queryKey: qk.accountCenter,
    queryFn: () => gateways.account.getAccountCenterConfig(),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/** Social connectors this tenant offers (unauthenticated). */
export function useSocialConnectors(enabled = true) {
  return useQuery({
    queryKey: qk.socialConnectors,
    queryFn: () => gateways.account.listSocialConnectors(),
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
