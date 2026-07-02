import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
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

export function useDeleteCategory(typeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.categories.remove(id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.typeCategories(typeId) }),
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
