import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateCategoryInput,
  CreateEventTypeInput,
  UpdateEventTypeInput,
} from "@/core/ports";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useEventTypes(enabled = true) {
  return useQuery({
    queryKey: qk.eventTypes,
    queryFn: () => gateways.eventTypes.list(),
    enabled,
  });
}

export function useCreateEventType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEventTypeInput) =>
      gateways.eventTypes.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.eventTypes }),
  });
}

export function useUpdateEventType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateEventTypeInput }) =>
      gateways.eventTypes.update(vars.id, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.eventTypes }),
  });
}

export function useDeleteEventType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.eventTypes.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.eventTypes }),
  });
}

export function useTypeCategories(typeId: string | undefined) {
  return useQuery({
    queryKey: qk.typeCategories(typeId ?? ""),
    queryFn: () => gateways.eventTypes.listCategories(typeId!),
    enabled: Boolean(typeId),
  });
}

export function useCreateCategory(typeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) =>
      gateways.eventTypes.createCategory(typeId, input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.typeCategories(typeId) }),
  });
}
