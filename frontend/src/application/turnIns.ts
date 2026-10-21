import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useTurnInParticipants(
  eventId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.turnIns(eventId ?? ""),
    queryFn: () => gateways.registrations.listTurnIns(eventId!),
    enabled: Boolean(eventId) && enabled,
  });
}

export function useSetTurnedIn(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { registrationId: string; turnedIn: boolean }) =>
      gateways.registrations.setTurnedIn(input.registrationId, input.turnedIn),
    onSuccess: (_registration, input) => {
      void queryClient.invalidateQueries({ queryKey: qk.turnIns(eventId) });
      void queryClient.invalidateQueries({
        queryKey: qk.participants(eventId),
      });
      void queryClient.invalidateQueries({ queryKey: qk.scoringBoards });
      void queryClient.invalidateQueries({
        queryKey: ["events", eventId, "results"],
      });
      void queryClient.invalidateQueries({
        queryKey: qk.scoringContext(input.registrationId),
      });
    },
  });
}
