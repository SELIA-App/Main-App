import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateCategoryInput, CreateEventInput } from "@/core/ports";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useEvents() {
  return useQuery({ queryKey: qk.events, queryFn: () => gateways.events.list() });
}

/** Admin: all events (requires manage:events). */
export function useAdminEvents(enabled = true) {
  return useQuery({
    queryKey: [...qk.events, "all"],
    queryFn: () => gateways.events.listAll(),
    enabled,
  });
}

export function useCategories(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.categories(eventId ?? ""),
    queryFn: () => gateways.events.listCategories(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEventInput) => gateways.events.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  });
}

export function useCreateCategory(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) =>
      gateways.events.createCategory(eventId, input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.categories(eventId) }),
  });
}
