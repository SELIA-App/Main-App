import { useQuery } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/**
 * The Logto notification log (`GET /logto-notifications`, `system:admin`).
 * `staleTime: 0` and no cache reuse: every page open and every search hits
 * the service, which is the source of truth for what Logto just sent.
 * `q` is sent only when it has 3+ characters.
 */
export function useLogtoNotifications(q: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.logtoNotifications(q),
    queryFn: () => gateways.logtoNotifications.list(q),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    enabled,
  });
}
