import { useQuery } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/** Build metadata of the running API (`GET /health`); fetched once per session. */
export function useHealth() {
  return useQuery({
    queryKey: qk.health,
    queryFn: () => gateways.system.health(),
    staleTime: Infinity,
  });
}
