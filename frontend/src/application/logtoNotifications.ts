import { useInfiniteQuery } from "@tanstack/react-query";
import type { LogtoNotificationFilter } from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

const PAGE_SIZE = 50;

/**
 * The Logto notification log (`GET /logto-notifications`, `system:admin`),
 * newest first, one page of {@link PAGE_SIZE} at a time; there is a next page
 * while fewer than `total` entries have been loaded. `staleTime: 0` and no
 * cache reuse: every page open and every filter change hits the service,
 * which is the source of truth for what Logto just sent.
 */
export function useLogtoNotifications(
  filter: LogtoNotificationFilter,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: qk.logtoNotifications(filter),
    queryFn: ({ pageParam }) =>
      gateways.logtoNotifications.list({
        ...filter,
        page: pageParam,
        size: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.entries.length > 0 && last.page * last.size < last.total
        ? last.page + 1
        : undefined,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    enabled,
  });
}
