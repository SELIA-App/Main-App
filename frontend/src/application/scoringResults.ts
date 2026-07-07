import { useQuery } from "@tanstack/react-query";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/** Ranked results for a category scope. */
export function useCategoryResults(
  eventId: string | undefined,
  categoryId: string | undefined,
) {
  return useQuery({
    queryKey: qk.categoryResults(eventId ?? "", categoryId ?? ""),
    queryFn: () => gateways.scoringResults.categoryResults(eventId!, categoryId!),
    enabled: Boolean(eventId) && Boolean(categoryId),
  });
}

/** Ranked results for a subcategory scope. */
export function useSubcategoryResults(
  eventId: string | undefined,
  subcategoryId: string | undefined,
) {
  return useQuery({
    queryKey: qk.subcategoryResults(eventId ?? "", subcategoryId ?? ""),
    queryFn: () =>
      gateways.scoringResults.subcategoryResults(eventId!, subcategoryId!),
    enabled: Boolean(eventId) && Boolean(subcategoryId),
  });
}
