import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TurnInParticipantDto } from "@/core/entities";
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

/**
 * Marks work turned in (or not). The list shows the change at once and keeps
 * the server's time once it answers, instead of reloading the whole
 * participant list after every click; a failure puts the row back.
 */
export function useSetTurnedIn(eventId: string) {
  const queryClient = useQueryClient();
  const key = qk.turnIns(eventId);
  const patch = (registrationId: string, turnedInAt: string | null) =>
    queryClient.setQueryData<TurnInParticipantDto[]>(key, (rows) =>
      rows?.map((row) =>
        row.registrationId === registrationId ? { ...row, turnedInAt } : row,
      ),
    );
  return useMutation({
    mutationFn: (input: { registrationId: string; turnedIn: boolean }) =>
      gateways.registrations.setTurnedIn(input.registrationId, input.turnedIn),
    onMutate: async ({ registrationId, turnedIn }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient
        .getQueryData<TurnInParticipantDto[]>(key)
        ?.find((row) => row.registrationId === registrationId)?.turnedInAt;
      patch(registrationId, turnedIn ? new Date().toISOString() : null);
      return { previous: previous ?? null };
    },
    onError: (_error, { registrationId }, context) => {
      if (context) patch(registrationId, context.previous);
    },
    onSuccess: (registration, input) => {
      patch(input.registrationId, registration.turnedInAt);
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
