import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gateways } from "@/services/container";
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
