import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TurnInChangeDto, TurnInParticipantDto } from "@/core/entities";
import { applyTurnInChanges, setLineTurnedIn } from "@/ui/lib/turnInUnits";
import { gateways } from "@/services/container";
import {
  useLiveChanges,
  type LiveChangeOptions,
  type LiveStatus,
} from "./liveChanges";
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
 * What other desks mark, arrivals at the Registry and „Няма да дойде“, polled
 * while the page is open. Rows in `saving` are
 * left alone: the desk's own click shows already and its answer follows.
 * `onChanged` gets the rows whose state another desk changed. A registration
 * the list does not have yet, or one cancelled since, reloads the list instead.
 */
export function useTurnInLiveChanges(
  eventId: string,
  enabled: boolean,
  { saving, onChanged }: LiveChangeOptions,
): LiveStatus {
  const queryClient = useQueryClient();
  const key = qk.turnIns(eventId);
  return useLiveChanges<TurnInChangeDto>({
    key,
    enabled,
    fetch: (since) => gateways.registrations.turnInChanges(eventId, since),
    apply: (changes) => {
      const rows = queryClient.getQueryData<TurnInParticipantDto[]>(key);
      if (!rows) return;
      const result = applyTurnInChanges(rows, changes, saving);
      if (result.reload) {
        void queryClient.invalidateQueries({ queryKey: key, exact: true });
        return;
      }
      if (result.changed.length === 0) return;
      queryClient.setQueryData<TurnInParticipantDto[]>(key, result.rows);
      onChanged?.(result.changed);
    },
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
  const patch = (participationId: string, turnedInAt: string | null) =>
    queryClient.setQueryData<TurnInParticipantDto[]>(key, (rows) =>
      rows ? setLineTurnedIn(rows, participationId, turnedInAt) : rows,
    );
  return useMutation({
    mutationFn: (input: {
      registrationId: string;
      participationId: string;
      isMain: boolean;
      categoryId: string;
      turnedIn: boolean;
    }) =>
      gateways.registrations.setTurnedIn(
        input.registrationId,
        input.turnedIn,
        input.categoryId,
      ),
    onMutate: async ({ participationId, turnedIn }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient
        .getQueryData<TurnInParticipantDto[]>(key)
        ?.find((row) => row.participationId === participationId)?.turnedInAt;
      patch(participationId, turnedIn ? new Date().toISOString() : null);
      return { previous: previous ?? null };
    },
    onError: (_error, { participationId }, context) => {
      if (context) patch(participationId, context.previous);
    },
    onSuccess: (registration, input) => {
      // The answer carries only the main participation's time; for another
      // one the list reloads to get the server's.
      if (input.isMain) patch(input.participationId, registration.turnedInAt);
      else void queryClient.invalidateQueries({ queryKey: key, exact: true });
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
