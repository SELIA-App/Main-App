import { useEffect, useRef } from "react";
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { LiveChangesDto } from "@/core/entities";

/** What a desk's page tells the poll about itself. */
export interface LiveChangeOptions {
  /** Rows the desk is saving itself: their own answer is on its way. */
  saving: ReadonlySet<string>;
  /** The rows whose state another desk changed, after they are applied. */
  onChanged?: (registrationIds: string[]) => void;
}

/** How often a desk asks what others changed, while its page is visible. */
export const LIVE_POLL_MS = 10_000;

/**
 * Keeps a desk's list current with what others mark, for the phones these
 * desks run on over a poor connection: instead of reloading the list it polls
 * a small endpoint for the rows changed since the last poll and hands them to
 * `apply`. The first poll has no `since` and brings every row once. Polling
 * pauses while the page is hidden (TanStack Query stops intervals in the
 * background).
 */
export function useLiveChanges<T>({
  key,
  enabled,
  fetch,
  apply,
}: {
  key: QueryKey;
  enabled: boolean;
  fetch: (since: string | undefined) => Promise<LiveChangesDto<T>>;
  apply: (changes: T[]) => void;
}) {
  const qc = useQueryClient();
  const queryKey = [...key, "changes"];
  // The latest `apply`, so the poll never runs a stale one.
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });
  useQuery({
    queryKey,
    enabled,
    refetchInterval: LIVE_POLL_MS,
    staleTime: 0,
    // The previous poll's cursor is this query's data.
    queryFn: async () => {
      const since = qc.getQueryData<string>(queryKey);
      const { cursor, changes } = await fetch(since);
      if (changes.length > 0) applyRef.current(changes);
      return cursor;
    },
  });
}
