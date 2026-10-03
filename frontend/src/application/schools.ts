import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateSchoolDto,
  ListSchoolsQuery,
  UpdateSchoolDto,
} from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useSchools(region?: string) {
  return useQuery({
    queryKey: qk.schools(region),
    // Admin exports still need names for registrations whose school was later
    // deactivated; registration selectors use the active-only city endpoints.
    queryFn: () => gateways.schools.list({ region, status: "all" }),
  });
}

export function useSchoolsQuery(query?: ListSchoolsQuery) {
  return useQuery({
    queryKey: qk.schoolsQuery(query),
    queryFn: () => gateways.schools.list(query),
  });
}

export function useSchoolTypes() {
  return useQuery({
    queryKey: qk.schoolTypes,
    queryFn: () => gateways.schools.listTypes(),
  });
}

/** Distinct cities (settlement + region) that power the city selector. */
export function useSchoolCities() {
  return useQuery({
    queryKey: qk.schoolCities,
    queryFn: () => gateways.schools.listCities(),
  });
}

/**
 * Active schools within a chosen city; disabled until a city is selected.
 * Pass the currently selected school as `includeId` to keep it in the list
 * (and resolvable by id) even after it has been closed.
 */
export function useSchoolsByCity(
  city: string | undefined,
  includeId?: string | null,
) {
  return useQuery({
    queryKey: qk.schoolsByCity(city ?? "", includeId ?? undefined),
    queryFn: () => gateways.schools.listByCity(city!, includeId ?? undefined),
    enabled: Boolean(city),
  });
}

export function useCreateSchool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSchoolDto) => gateways.schools.create(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["schools"] });
    },
  });
}

export function useUpdateSchool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSchoolDto }) =>
      gateways.schools.update(id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["schools"] });
    },
  });
}
