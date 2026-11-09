import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ParticipantListDto } from "@/core/entities";
import { gateways } from "@/services/container";
import { applyAdditionalCategoryChanges } from "@/ui/lib/participations";
import { type LiveChangeOptions, type LiveStatus, useLiveChanges } from "./liveChanges";
import { qk } from "./queryKeys";

/** The list, the boards and the turn-in lists all read participations. */
export function useRefreshAfterParticipationChange(eventId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["events", eventId, "participations"] }),
      qc.invalidateQueries({ queryKey: qk.participants(eventId) }),
      qc.invalidateQueries({ queryKey: qk.participantRows(eventId) }),
      qc.invalidateQueries({ queryKey: qk.accommodationParticipants(eventId) }),
      qc.invalidateQueries({ queryKey: qk.turnIns(eventId) }),
      qc.invalidateQueries({ queryKey: qk.scoringBoards }),
      qc.invalidateQueries({ queryKey: qk.scoringOverview(eventId) }),
    ]);
}

export function useParticipations(
  eventId: string | undefined,
  registrationId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.participations(eventId ?? "", registrationId ?? ""),
    queryFn: () => gateways.participations.list(eventId!, registrationId!),
    enabled: Boolean(eventId && registrationId) && enabled,
  });
}

/**
 * What others add or remove on the „Допълнителни категории“ screen, polled while
 * it is open. A person the list does not have, or one cancelled since, reloads
 * the list; an open panel re-reads its categories.
 */
export function useAdditionalCategoriesLiveChanges(
  eventId: string,
  enabled: boolean,
  { onChanged }: Pick<LiveChangeOptions, "onChanged">,
): LiveStatus {
  const qc = useQueryClient();
  const key = qk.participantRows(eventId);
  return useLiveChanges({
    key,
    enabled,
    fetch: (since) => gateways.participations.changes(eventId, since),
    apply: (changes) => {
      const list = qc.getQueryData<ParticipantListDto>(key);
      if (!list) return;
      const applied = applyAdditionalCategoryChanges(list.participants, changes);
      if (applied.reload) {
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return;
      }
      if (applied.changed.length === 0) return;
      qc.setQueryData<ParticipantListDto>(key, (prev) =>
        prev && { ...prev, participants: applied.rows },
      );
      for (const id of applied.changed) {
        void qc.invalidateQueries({ queryKey: qk.participations(eventId, id) });
      }
      onChanged?.(applied.changed);
    },
  });
}

export function useAddParticipation(eventId: string, registrationId: string) {
  const refresh = useRefreshAfterParticipationChange(eventId);
  return useMutation({
    mutationFn: (categoryId: string) =>
      gateways.participations.add(eventId, registrationId, categoryId),
    onSuccess: refresh,
  });
}

export function useRemoveParticipation(eventId: string, registrationId: string) {
  const refresh = useRefreshAfterParticipationChange(eventId);
  return useMutation({
    mutationFn: (participationId: string) =>
      gateways.participations.remove(eventId, registrationId, participationId),
    onSuccess: refresh,
  });
}
