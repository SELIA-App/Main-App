import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
  WorkDeclarationChange,
  WorkDeclarationInput,
  WorkDeclarationSignatureInput,
} from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/** „Служебни декларации“ (`system:admin`): every declaration with its counts. */
export function useWorkDeclarations() {
  return useQuery({
    queryKey: qk.workDeclarations,
    queryFn: () => gateways.workDeclarations.list(),
  });
}

/** Everyone who signed a declaration, with all of their signatures. */
export function useWorkDeclarationSigners() {
  return useQuery({
    queryKey: qk.workDeclarationSigners,
    queryFn: () => gateways.workDeclarations.listSigners(),
  });
}

/**
 * After any change: the declarations (counts), the signers, and the team
 * pages, which show each member's active declarations.
 */
function useRefresh() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.workDeclarations }),
      qc.invalidateQueries({ queryKey: ["events"], predicate: (q) => q.queryKey[2] === "team" }),
    ]);
}

const showError = (fallback: string) => (error: Error) =>
  toast.error(error instanceof ApiError ? error.message : fallback);

export function useCreateWorkDeclaration() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: WorkDeclarationInput) => gateways.workDeclarations.create(input),
    onSuccess: refresh,
    onError: showError("Декларацията не беше създадена. Опитайте отново."),
  });
}

export function useUpdateWorkDeclaration() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (vars: { id: string; change: WorkDeclarationChange }) =>
      gateways.workDeclarations.update(vars.id, vars.change),
    onSuccess: refresh,
    onError: showError("Декларацията не беше запазена. Опитайте отново."),
  });
}

export function useDeleteWorkDeclaration() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => gateways.workDeclarations.remove(id),
    onSuccess: refresh,
    onError: showError("Декларацията не беше изтрита. Опитайте отново."),
  });
}

export function useSignWorkDeclaration() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: WorkDeclarationSignatureInput) =>
      gateways.workDeclarations.sign(input),
    onSuccess: refresh,
    onError: showError("Подписът не беше отбелязан. Опитайте отново."),
  });
}

export function useChangeWorkDeclarationSignedOn() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (vars: { id: string; signedOn: string }) =>
      gateways.workDeclarations.changeSignedOn(vars.id, vars.signedOn),
    onSuccess: refresh,
    onError: showError("Датата не беше запазена. Опитайте отново."),
  });
}

export function useRemoveWorkDeclarationSignature() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => gateways.workDeclarations.removeSignature(id),
    onSuccess: refresh,
    onError: showError("Подписът не беше премахнат. Опитайте отново."),
  });
}
