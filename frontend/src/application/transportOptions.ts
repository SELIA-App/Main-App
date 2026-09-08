import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { TransportOptionGroupInput } from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

function reportMutationError(error: unknown): void {
  toast.error(
    error instanceof ApiError ? error.message : "Действието не бе изпълнено. Опитайте отново.",
  );
}

/**
 * The event's admin-configured transport questions (public). Both the register
 * wizard and the admin Transport tab read from this one cache entry.
 */
export function useTransportOptions(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.transportOptions(eventId ?? ""),
    queryFn: () => gateways.events.listTransportOptions(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useCreateTransportOption(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TransportOptionGroupInput) =>
      gateways.events.createTransportOption(eventId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.transportOptions(eventId) }),
    onError: reportMutationError,
  });
}

export function useUpdateTransportOption(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { groupId: string; input: Partial<TransportOptionGroupInput> }) =>
      gateways.events.updateTransportOption(eventId, vars.groupId, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.transportOptions(eventId) }),
    onError: reportMutationError,
  });
}

export function useDeleteTransportOption(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => gateways.events.deleteTransportOption(eventId, groupId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.transportOptions(eventId) }),
    onError: reportMutationError,
  });
}
