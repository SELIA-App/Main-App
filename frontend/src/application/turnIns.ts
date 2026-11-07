import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TurnInChangeDto, TurnInParticipantDto } from "@/core/entities";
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
      const byId = new Map(rows.map((row) => [row.registrationId, row]));
      if (changes.some((c) => byId.has(c.registrationId) !== c.active)) {
        void queryClient.invalidateQueries({ queryKey: key, exact: true });
        return;
      }
      const updates = new Map(
        changes
          .filter((c) => {
            const row = byId.get(c.registrationId);
            return (
              c.active &&
              row !== undefined &&
              !saving.has(c.registrationId) &&
              (row.turnedInAt !== c.turnedInAt ||
                row.attended !== c.attended ||
                row.willAttend !== c.willAttend)
            );
          })
          .map((c) => [c.registrationId, c]),
      );
      const changed = [...updates.keys()];
      if (changed.length === 0) return;
      queryClient.setQueryData<TurnInParticipantDto[]>(key, (prev) =>
        prev?.map((row) => {
          const c = updates.get(row.registrationId);
          return c
            ? {
                ...row,
                turnedInAt: c.turnedInAt,
                attended: c.attended,
                willAttend: c.willAttend,
              }
            : row;
        }),
      );
      onChanged?.(changed);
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
