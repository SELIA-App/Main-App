import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateJuryAssignmentInput,
  CreatePhaseInput,
  ImportAutomaticScoresInput,
  UpdatePhaseInput,
  UpsertScoringConfigInput,
} from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

// ---- Judge directory ----

export function useJudges(enabled = true) {
  return useQuery({
    queryKey: qk.judges,
    queryFn: () => gateways.scoringAdmin.listJudges(),
    enabled,
  });
}

// ---- Jury assignments ----

export function useJuryAssignments(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.jury(eventId ?? ""),
    queryFn: () => gateways.scoringAdmin.listJury(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useAssignJury(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateJuryAssignmentInput) =>
      gateways.scoringAdmin.assignJury(eventId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.jury(eventId) }),
  });
}

export function useRemoveJury(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.scoringAdmin.removeJury(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.jury(eventId) }),
  });
}

// ---- Scoring config ----

export function useScoringConfigs(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.scoringConfigs(eventId ?? ""),
    queryFn: () => gateways.scoringAdmin.listConfigs(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useUpsertScoringConfig(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertScoringConfigInput) =>
      gateways.scoringAdmin.upsertConfig(eventId, input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.scoringConfigs(eventId) }),
  });
}

// ---- Phases ----

export function usePhases(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.phases(eventId ?? ""),
    queryFn: () => gateways.scoringAdmin.listPhases(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useCreatePhase(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePhaseInput) =>
      gateways.scoringAdmin.createPhase(eventId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.phases(eventId) }),
  });
}

export function useUpdatePhase(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdatePhaseInput }) =>
      gateways.scoringAdmin.updatePhase(vars.id, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.phases(eventId) }),
  });
}

export function useDeletePhase(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.scoringAdmin.deletePhase(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.phases(eventId) }),
  });
}

export function useImportAutomaticScores(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ImportAutomaticScoresInput) =>
      gateways.scoringAdmin.importAutomaticScores(eventId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events", eventId, "results"] });
    },
  });
}
