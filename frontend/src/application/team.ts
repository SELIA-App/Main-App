import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

function reportTeamError(error: unknown): void {
  toast.error(
    error instanceof ApiError
      ? error.message
      : "Действието не бе изпълнено. Опитайте отново.",
  );
}

/**
 * The event's team: the team page (`events:admin`) and the Owner and escort
 * pickers (`schedule:admin`, `logistics:admin`).
 */
export function useEventTeam(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.team(eventId ?? ""),
    queryFn: () => gateways.team.list(eventId!),
    enabled: Boolean(eventId) && enabled,
  });
}

/** Accounts to add, by name, e-mail or phone (at least 3 characters). */
export function useTeamCandidates(eventId: string | undefined, query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: [...qk.team(eventId ?? ""), "candidates", q] as const,
    queryFn: () => gateways.team.searchCandidates(eventId!, q),
    enabled: Boolean(eventId) && q.length >= 3,
    staleTime: 30_000,
  });
}

export function useAddTeamMembers(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (subjects: string[]) => gateways.team.add(eventId, subjects),
    onSuccess: (members) => qc.setQueryData(qk.team(eventId), members),
    onError: reportTeamError,
  });
}

export function useRemoveTeamMember(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (subject: string) => gateways.team.remove(eventId, subject),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.team(eventId) }),
    onError: reportTeamError,
  });
}
