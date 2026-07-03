import { useQuery } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useSchools(region?: string) {
  return useQuery({
    queryKey: qk.schools(region),
    queryFn: () => gateways.schools.list(region),
  });
}

/** Distinct cities (settlement + region) that power the city selector. */
export function useSchoolCities() {
  return useQuery({
    queryKey: qk.schoolCities,
    queryFn: () => gateways.schools.listCities(),
  });
}

/** Schools within a chosen city; disabled until a city is selected. */
export function useSchoolsByCity(city: string | undefined) {
  return useQuery({
    queryKey: qk.schoolsByCity(city ?? ""),
    queryFn: () => gateways.schools.listByCity(city!),
    enabled: Boolean(city),
  });
}
