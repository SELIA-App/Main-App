import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  CreateEventInput,
  DeleteEventInput,
  UpdateEventInput,
} from "@/core/ports";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useEvents(enabled = true) {
  return useQuery({
    queryKey: qk.events,
    queryFn: () => gateways.events.list(),
    enabled,
  });
}

/**
 * One event by its UUID or slug, whatever its status — the participant
 * portal's `/me/<slug>` pages, which must also open for a closed event.
 * `null` when no event has that id or slug.
 */
export function useEvent(idOrSlug: string, enabled = true) {
  return useQuery({
    queryKey: qk.event(idOrSlug),
    queryFn: async () => {
      try {
        return await gateways.events.get(idOrSlug);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    enabled: enabled && idOrSlug !== "",
  });
}

/** Staff: all events (requires any backoffice permission). */
export function useAdminEvents(enabled = true) {
  return useQuery({
    queryKey: [...qk.events, "all"],
    queryFn: () => gateways.events.listAll(),
    enabled,
  });
}

/** Categories available for an event (resolved via its type). */
export function useCategories(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.categories(eventId ?? ""),
    queryFn: () => gateways.events.listCategories(eventId!),
    enabled: Boolean(eventId && UUID_REGEX.test(eventId)),
  });
}

/**
 * Subcategory names by id across the given categories (subcategories are
 * only listable per category). `isLoading` until every list has resolved.
 */
export function useSubcategoryNames(categoryIds: string[]) {
  return useQueries({
    queries: categoryIds.map((categoryId) => ({
      queryKey: qk.subcategories(categoryId),
      queryFn: () => gateways.categories.listSubcategories(categoryId),
    })),
    combine: (results) => {
      const names = new Map<string, string>();
      const list = results.flatMap((r) => r.data ?? []);
      for (const sub of list) names.set(sub.id, sub.name);
      return { names, list, isLoading: results.some((r) => r.isLoading) };
    },
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEventInput) => gateways.events.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  });
}

export function useUpdateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateEventInput }) =>
      gateways.events.update(vars.id, vars.input),
    onSuccess: () => {
      // The scoring page resolves its event from the admin event-list cache.
      // Update that cache immediately, rather than waiting for its refetch, so
      // a phase selection remains visible as soon as the PATCH succeeds.
      void qc.invalidateQueries({ queryKey: qk.events });
    },
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: DeleteEventInput }) =>
      gateways.events.remove(vars.id, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  });
}
