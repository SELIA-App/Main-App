import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateEventInput,
  DeleteEventInput,
  UpdateEventInput,
} from "@/core/ports";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useEvents() {
  return useQuery({
    queryKey: qk.events,
    queryFn: () => gateways.events.list(),
  });
}

/** Admin: all events (requires manage:events). */
export function useAdminEvents(enabled = true) {
  return useQuery({
    queryKey: [...qk.events, "all"],
    queryFn: () => gateways.events.listAll(),
    enabled,
  });
}

/** Categories available for an event (resolved via its type). */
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

export function useUpdateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateEventInput }) =>
      gateways.events.update(vars.id, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: DeleteEventInput }) =>
      gateways.events.remove(vars.id, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  });
}
