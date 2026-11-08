import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CategoryLabelInput } from "@/core/entities";
import type {
  CreateCategoryInput,
  CreateSubcategoryInput,
  UpdateCategoryInput,
  UpdateSubcategoryInput,
} from "@/core/ports";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useUpdateCategory(typeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateCategoryInput }) =>
      gateways.categories.update(vars.id, vars.input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.typeCategories(typeId) }),
  });
}

/** Saves a category's labels; `typeId` for a template, `eventId` for an event's own category. */
export function useSetCategoryLabels(owner: { typeId?: string; eventId?: string }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; labels: CategoryLabelInput[] }) =>
      gateways.categories.setLabels(vars.id, vars.labels),
    onSuccess: () => {
      if (owner.eventId) invalidateEventCategories(qc, owner.eventId);
      if (owner.typeId)
        qc.invalidateQueries({ queryKey: qk.typeCategories(owner.typeId) });
    },
  });
}

export function useDeleteCategory(typeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.categories.remove(id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.typeCategories(typeId) }),
  });
}

// --- Event-scoped categories (per-event customization) ---

function invalidateEventCategories(
  qc: ReturnType<typeof useQueryClient>,
  eventId: string,
) {
  qc.invalidateQueries({ queryKey: qk.categories(eventId) });
  qc.invalidateQueries({ queryKey: qk.ownedCategories(eventId) });
}

/** The event's OWN categories only (empty = still using type defaults). */
export function useEventOwnedCategories(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.ownedCategories(eventId ?? ""),
    queryFn: () => gateways.events.listOwnedCategories(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useCreateEventCategory(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) =>
      gateways.events.createCategory(eventId, input),
    onSuccess: () => invalidateEventCategories(qc, eventId),
  });
}

export function useUpdateEventCategory(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateCategoryInput }) =>
      gateways.categories.update(vars.id, vars.input),
    onSuccess: () => invalidateEventCategories(qc, eventId),
  });
}

export function useDeleteEventCategory(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.categories.remove(id),
    onSuccess: () => invalidateEventCategories(qc, eventId),
  });
}

export function useSubcategories(categoryId: string | undefined) {
  return useQuery({
    queryKey: qk.subcategories(categoryId ?? ""),
    queryFn: () => gateways.categories.listSubcategories(categoryId!),
    enabled: Boolean(categoryId),
  });
}

export function useCreateSubcategory(categoryId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSubcategoryInput) =>
      gateways.categories.createSubcategory(categoryId, input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.subcategories(categoryId) }),
  });
}

export function useUpdateSubcategory(categoryId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateSubcategoryInput }) =>
      gateways.categories.updateSubcategory(vars.id, vars.input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.subcategories(categoryId) }),
  });
}

export function useDeleteSubcategory(categoryId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.categories.removeSubcategory(id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.subcategories(categoryId) }),
  });
}
