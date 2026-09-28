import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  EventDto,
  RegistrationDto,
  RegistrationForm,
} from "@/core/entities";
import type {
  AdminRegistrationUpdate,
  ExportParticipantsInput,
} from "@/core/ports";
import { gateways } from "@/services/container";
import { useEvents } from "./events";
import { qk } from "./queryKeys";

export function useRegisterForEvent(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form: RegistrationForm) =>
      gateways.registrations.register(eventId, form),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.myRegistration(eventId) }),
  });
}

/**
 * All of the signed-in user's registrations, gathered by querying each event's
 * `getMine` (there is no list-all endpoint). N is the event count; `getMine`
 * 404-maps to null. Reuses `qk.myRegistration` keys so edits/cancels invalidate
 * the dashboard for free.
 */
export function useMyRegistrations(enabled = true) {
  const events = useEvents();
  const list = events.data ?? [];
  const results = useQueries({
    queries: list.map((event) => ({
      queryKey: qk.myRegistration(event.id),
      queryFn: () => gateways.registrations.getMine(event.id),
      enabled: enabled && Boolean(event.id),
    })),
  });
  const data = list
    .map((event, i) => ({ event, registration: results[i]?.data ?? null }))
    .filter((x) => x.registration != null) as {
    event: EventDto;
    registration: RegistrationDto;
  }[];
  const isLoading = events.isLoading || results.some((r) => r.isLoading);
  return { data, isLoading };
}

export function useMyRegistration(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.myRegistration(eventId ?? ""),
    queryFn: () => gateways.registrations.getMine(eventId!),
    enabled: Boolean(eventId) && enabled,
  });
}

export function useUpdateMyRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<RegistrationForm>) =>
      gateways.registrations.updateMine(eventId, input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.myRegistration(eventId) }),
  });
}

export function useCancelMyRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      gateways.registrations.cancelMine(eventId, reason),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.myRegistration(eventId) }),
  });
}

export function useAdminCancelRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; reason?: string }) =>
      gateways.registrations.adminCancel(vars.id, vars.reason),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.participants(eventId) }),
  });
}

export function useEventParticipants(
  eventId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.participants(eventId ?? ""),
    queryFn: () => gateways.registrations.listParticipants(eventId!),
    enabled: Boolean(eventId) && enabled,
  });
}

/** Admin: update a registration's status/attendance, then refresh the list. */
export function useAdminUpdateRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: AdminRegistrationUpdate }) =>
      gateways.registrations.adminUpdate(vars.id, vars.input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.participants(eventId) }),
  });
}

export function useExportSchema(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.exportSchema(eventId ?? ""),
    queryFn: () => gateways.registrations.getExportSchema(eventId!),
    enabled: Boolean(eventId) && enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useExportParticipants(eventId: string | undefined) {
  return useMutation({
    mutationFn: (input: ExportParticipantsInput) =>
      gateways.registrations.exportParticipants(eventId!, input),
  });
}

