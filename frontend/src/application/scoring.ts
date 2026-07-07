import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ScoreInput } from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/** The jury member's scoring context for one registration (criteria + own values). */
export function useScoringContext(
  registrationId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.scoringContext(registrationId ?? ""),
    queryFn: () => gateways.scoring.getContext(registrationId!),
    enabled: Boolean(registrationId) && enabled,
  });
}

/** Save per-criterion values as a draft, then refresh the context. */
export function useSubmitScores(registrationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scores: ScoreInput[]) =>
      gateways.scoring.submit(registrationId, scores),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.scoringContext(registrationId) }),
  });
}

/** Mark the caller's scoring complete, then refresh the context. */
export function useFinishScores(registrationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gateways.scoring.finish(registrationId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.scoringContext(registrationId) });
      qc.invalidateQueries({ queryKey: qk.scoringQueue });
    },
  });
}

/** The caller's own scoring queue (assigned participants, grouped by event). */
export function useScoringQueue(enabled = true) {
  return useQuery({
    queryKey: qk.scoringQueue,
    queryFn: () => gateways.scoring.getQueue(),
    enabled,
  });
}
