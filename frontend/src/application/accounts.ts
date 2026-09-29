import { gateways } from "@/services/container";
import { useQuery } from "@tanstack/react-query";
import { qk } from "./queryKeys";

export function useEmptyAccounts(enabled = true) {
  return useQuery({
    queryKey: qk.emptyAccounts,
    queryFn: () => gateways.accounts.listEmpty(),
    enabled,
  });
}
