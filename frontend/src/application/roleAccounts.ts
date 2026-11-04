import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { AccountNames, NewAccountInput, RoleChange } from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/** „Потребители с роли“ (`system:admin`): accounts holding our roles. */
export function useRoleAccounts() {
  return useQuery({
    queryKey: qk.roleAccounts,
    queryFn: () => gateways.roleAccounts.list(),
  });
}

/** Every role of ours; on this page all of them may be given. */
export function useAllRoles() {
  return useQuery({
    queryKey: [...qk.roleAccounts, "roles"] as const,
    queryFn: () => gateways.roleAccounts.listRoles(),
  });
}

/** Any accounts by name, e-mail or phone (at least 3 characters). */
export function useRoleAccountSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: [...qk.roleAccounts, "search", q] as const,
    queryFn: () => gateways.roleAccounts.search(q),
    enabled: q.length >= 3,
    staleTime: 30_000,
  });
}

/** A new account with no role; errors are shown by the dialog. */
export function useCreateRoleAccount() {
  return useMutation({
    mutationFn: (input: NewAccountInput) => gateways.roleAccounts.create(input),
  });
}

export function useChangeAccountRoles() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { subject: string; change: RoleChange }) =>
      gateways.roleAccounts.changeRoles(vars.subject, vars.change),
    // The account may join or leave the list, and team pages show roles too.
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.roleAccounts }),
        qc.invalidateQueries({ queryKey: ["events"], predicate: (q) => q.queryKey[2] === "team" }),
      ]),
    onError: (error) =>
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Ролите не бяха запазени. Опитайте отново.",
      ),
  });
}

export function useRenameAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { subject: string; names: AccountNames }) =>
      gateways.roleAccounts.rename(vars.subject, vars.names),
    // Team pages show the names too.
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.roleAccounts }),
        qc.invalidateQueries({ queryKey: ["events"], predicate: (q) => q.queryKey[2] === "team" }),
      ]),
    onError: (error) =>
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Имената не бяха запазени. Опитайте отново.",
      ),
  });
}
