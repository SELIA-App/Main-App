import { useQuery } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useSchools(region?: string) {
  return useQuery({
    queryKey: qk.schools(region),
    queryFn: () => gateways.schools.list(region),
  });
}
