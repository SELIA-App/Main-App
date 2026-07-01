import { useMutation, useQuery } from "@tanstack/react-query";
import type { RegistrationForm } from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useRegisterForEvent(eventId: string) {
  return useMutation({
    mutationFn: (form: RegistrationForm) =>
      gateways.registrations.register(eventId, form),
  });
}

export function useEventParticipants(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.participants(eventId ?? ""),
    queryFn: () => gateways.registrations.listParticipants(eventId!),
    enabled: Boolean(eventId),
  });
}
