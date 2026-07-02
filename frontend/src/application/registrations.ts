import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RegistrationForm } from "@/core/entities";
import type { AdminRegistrationUpdate } from "@/core/ports";
import { gateways } from "@/services/container";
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
    mutationFn: () => gateways.registrations.cancelMine(eventId),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.myRegistration(eventId) }),
  });
}

export function useEventParticipants(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.participants(eventId ?? ""),
    queryFn: () => gateways.registrations.listParticipants(eventId!),
    enabled: Boolean(eventId),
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
