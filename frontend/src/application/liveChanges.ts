import { useEffect, useRef } from "react";
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { LiveChangesDto } from "@/core/entities";
import { refetchWhenOverdue } from "./polling";

/** What a desk's page tells the poll about itself. */
export interface LiveChangeOptions {
  /** Rows the desk is saving itself: their own answer is on its way. */
  saving: ReadonlySet<string>;
  /** The rows whose state another desk changed, after they are applied. */
  onChanged?: (registrationIds: string[]) => void;
}

/** How often a desk asks what others changed, while its page is visible. */
export const LIVE_POLL_MS = 10_000;

/** Where the polling stands, for the page's refresh indicator. */
export interface LiveStatus {
  /** When the data was last brought up to date (ms); 0 before the first poll. */
  updatedAt: number;
  /** A poll is under way. */
  fetching: boolean;
  /** The last poll failed; the data is as of `updatedAt`. */
  failed: boolean;
  intervalMs: number;
}

interface PollState {
  cursor: string;
  travelGroupsVersion?: string;
}

/**
 * Keeps a desk's list current with what others mark, for the phones these
 * desks run on over a poor connection: instead of reloading the list it polls
 * a small endpoint for the rows changed since the last poll and hands them to
 * `apply`. The first poll has no `since` and brings every row once. Polling
 * pauses while the page is hidden (TanStack Query stops intervals in the
 * background); coming back after a missed turn polls at once. A poll whose `travelGroupsVersion` differs from the previous
 * one reloads the list: a group move or note is not a change of one row.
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
}): LiveStatus {
  const qc = useQueryClient();
  const queryKey = [...key, "changes"];
  // The latest `apply`, so the poll never runs a stale one.
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });
  const poll = useQuery({
    queryKey,
    enabled,
    refetchInterval: LIVE_POLL_MS,
    refetchOnWindowFocus: refetchWhenOverdue(LIVE_POLL_MS),
    staleTime: 0,
    // The previous poll's cursor and group fingerprint are this query's data.
    queryFn: async (): Promise<PollState> => {
      const previous = qc.getQueryData<PollState>(queryKey);
      const { cursor, changes, travelGroupsVersion } = await fetch(previous?.cursor);
      if (changes.length > 0) applyRef.current(changes);
      if (
        previous?.travelGroupsVersion !== undefined &&
        previous.travelGroupsVersion !== travelGroupsVersion
      ) {
        void qc.invalidateQueries({ queryKey: key, exact: true });
      }
      return { cursor, travelGroupsVersion };
    },
  });
  return {
    updatedAt: poll.dataUpdatedAt,
    fetching: poll.isFetching,
    failed: poll.errorUpdatedAt > poll.dataUpdatedAt,
    intervalMs: LIVE_POLL_MS,
  };
}
