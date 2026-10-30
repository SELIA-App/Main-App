import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScoreInput } from "@/core/entities";
import { getApiAccessToken } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { useCategories } from "./events";
import { canScore, canWatchAllScoring, useMe } from "./me";
import { qk } from "./queryKeys";

/** The jury member's scoring context for one registration (criteria + own values). */
export function useScoringContext(
  registrationId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.scoringContext(registrationId ?? ""),
    queryFn: () => gateways.scoring.getContext(registrationId!),
    enabled: Boolean(registrationId) && enabled,
  });
}

/** Save per-criterion values as a draft, then refresh the context. */
export function useSubmitScores(registrationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scores: ScoreInput[]) =>
      gateways.scoring.submit(registrationId, scores),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.scoringContext(registrationId) }),
  });
}

/** Correct the caller's own finished scores, then refresh the context and boards. */
export function useCorrectMyScores(registrationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scores: ScoreInput[]) =>
      gateways.scoring.correctMine(registrationId, scores),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.scoringContext(registrationId) }),
        qc.invalidateQueries({ queryKey: qk.scoringBoards }),
      ]),
  });
}

/** Mark the caller's scoring complete, then refresh the context. */
export function useFinishScores(registrationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gateways.scoring.finish(registrationId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.scoringContext(registrationId) });
      qc.invalidateQueries({ queryKey: qk.scoringBoards });
    },
  });
}

/** Board data changes with every other juror's work; this is the fallback
 * when the realtime channel is unavailable (organizers have none). */
const BOARD_POLL_MS = 30_000;

/** The selected event's window state and the caller's tabs. */
export function useScoringOverview(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.scoringOverview(eventId ?? ""),
    queryFn: () => gateways.scoring.getOverview(eventId!),
    enabled: Boolean(eventId) && enabled,
    // The window opens/closes on its own; re-check now and then.
    refetchInterval: 60_000,
  });
}

/**
 * The event's categories the viewer works in: a juror without a see-all right
 * only the ones they are assigned to (the board's tabs), everyone else all.
 */
export function useAccessibleCategories(eventId: string | undefined) {
  const me = useMe();
  const categories = useCategories(eventId);
  const assignedOnly = canScore(me.data) && !canWatchAllScoring(me.data);
  const overview = useScoringOverview(eventId, assignedOnly);
  const assigned = new Set(
    (overview.data?.scopes ?? []).map((scope) => scope.categoryId),
  );
  return {
    data: assignedOnly
      ? categories.data?.filter((c) => assigned.has(c.id))
      : categories.data,
    isLoading:
      me.isLoading || categories.isLoading || (assignedOnly && overview.isLoading),
  };
}

/** Every participant of one category/subcategory with scores. */
export function useScoringBoard(
  scope:
    | { eventId: string; categoryId: string; subcategoryId: string | null }
    | undefined,
) {
  return useQuery({
    queryKey: qk.scoringBoard(
      scope?.eventId ?? "",
      scope?.categoryId ?? "",
      scope?.subcategoryId ?? null,
    ),
    queryFn: () =>
      gateways.scoring.getBoard(
        scope!.eventId,
        scope!.categoryId,
        scope!.subcategoryId,
      ),
    enabled: Boolean(scope),
    refetchInterval: BOARD_POLL_MS,
  });
}

/** A juror marks a participant's work turned in. */
export function useMarkTurnedIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (registrationId: string) =>
      gateways.scoring.markTurnedIn(registrationId),
    onSuccess: (_result, registrationId) => {
      qc.invalidateQueries({ queryKey: qk.scoringBoards });
      qc.invalidateQueries({ queryKey: qk.scoringContext(registrationId) });
    },
  });
}

/** An organizer corrects a juror's existing scores. */
export function useCorrectJurorScores(registrationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { jurySubject: string; scores: ScoreInput[] }) =>
      gateways.scoring.correctJurorScores(
        registrationId,
        input.jurySubject,
        input.scores,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.scoringBoards }),
  });
}

type ScoringSignal = "scoring" | "stop_scoring" | "scored";

export type ScoringChangeKind = "draft" | "finished" | "turned_in" | "corrected";

/** One change as organizers see it on the live activity feed. */
export interface ScoringActivity {
  id: number;
  registrationId: string;
  code: string;
  kind: ScoringChangeKind;
  actorSubject: string;
  actorName: string | null;
  jurySubject: string | null;
  juryName: string | null;
  at: Date;
}

type ServerMessage =
  | {
      type: "state";
      participants: {
        registrationId: string;
        activeScorers: number;
        scorers?: string[];
      }[];
    }
  | {
      type: ScoringSignal;
      registrationId: string;
      activeScorers: number;
      /** Who is scoring — only sent to organizers. */
      scorers?: string[];
    }
  | {
      type: "changed";
      registrationId: string;
      kind: ScoringChangeKind;
      /** Only sent to organizers. */
      code?: string;
      actorSubject?: string;
      actorName?: string | null;
      jurySubject?: string | null;
      juryName?: string | null;
      at?: string;
    };

const REALTIME_PROTOCOL = "selia-scoring";
const KEEPALIVE_MS = 10_000;
/**
 * How long the board waits after the last change before refetching, so a
 * burst of changes becomes one refresh; `maxWaitMs` caps the wait while
 * changes keep coming. Organizers watch closely; jurors are mid-scoring and
 * should not see their table reshuffle every few seconds.
 */
const REFRESH_DEBOUNCE = {
  organizer: { waitMs: 2_000, maxWaitMs: 5_000 },
  juror: { waitMs: 10_000, maxWaitMs: 30_000 },
} as const;
/** How long a changed row stays highlighted. */
const FLASH_MS = 4_000;
const MAX_ACTIVITY = 50;

/**
 * Live collaboration over `/ws/scoring`: who is scoring which participant
 * (counts for jurors, names for organizers), board refreshes when scores or
 * turn-ins change, and — for organizers — a feed of who changed what.
 */
export function useScoringRealtime(
  enabled: boolean,
  options: { organizer?: boolean } = {},
) {
  const organizer = options.organizer ?? false;
  const queryClient = useQueryClient();
  const socketRef = useRef<WebSocket | null>(null);
  const activeRegistrationRef = useRef<string | null>(null);
  const [activeScorers, setActiveScorers] = useState<Map<string, number>>(
    () => new Map(),
  );
  const [scorerSubjects, setScorerSubjects] = useState<Map<string, string[]>>(
    () => new Map(),
  );
  const [activity, setActivity] = useState<ScoringActivity[]>([]);
  const [flashing, setFlashing] = useState<Set<string>>(() => new Set());

  const send = useCallback((type: ScoringSignal, registrationId: string) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type, registrationId }));
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      activeRegistrationRef.current = null;
      setActiveScorers(new Map());
      setScorerSubjects(new Map());
      return;
    }

    let cancelled = false;
    let retryTimer: number | undefined;
    let keepaliveTimer: number | undefined;
    let refreshTimer: number | undefined;
    let firstPendingAt: number | null = null;
    let retryMs = 1_000;
    let activitySeq = 0;
    const flashTimers = new Map<string, number>();

    const { waitMs, maxWaitMs } =
      REFRESH_DEBOUNCE[organizer ? "organizer" : "juror"];
    const refreshBoards = () => {
      const now = Date.now();
      firstPendingAt ??= now;
      window.clearTimeout(refreshTimer);
      const delay = Math.min(waitMs, firstPendingAt + maxWaitMs - now);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        firstPendingAt = null;
        void queryClient.invalidateQueries({ queryKey: qk.scoringBoards });
      }, Math.max(0, delay));
    };

    const flash = (registrationId: string) => {
      setFlashing((current) => new Set(current).add(registrationId));
      window.clearTimeout(flashTimers.get(registrationId));
      flashTimers.set(
        registrationId,
        window.setTimeout(() => {
          flashTimers.delete(registrationId);
          setFlashing((current) => {
            const next = new Set(current);
            next.delete(registrationId);
            return next;
          });
        }, FLASH_MS),
      );
    };

    const setPresence = (
      registrationId: string,
      count: number,
      scorers: string[] | undefined,
    ) => {
      setActiveScorers((current) => {
        const next = new Map(current);
        if (count > 0) next.set(registrationId, count);
        else next.delete(registrationId);
        return next;
      });
      if (scorers) {
        setScorerSubjects((current) => {
          const next = new Map(current);
          if (scorers.length > 0) next.set(registrationId, scorers);
          else next.delete(registrationId);
          return next;
        });
      }
    };

    const connect = async () => {
      const token = await getApiAccessToken();
      if (cancelled) return;
      if (!token) {
        retryTimer = window.setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, 15_000);
        return;
      }
      const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(
        `${scheme}//${window.location.host}/ws/scoring`,
        [REALTIME_PROTOCOL, token],
      );
      socketRef.current = socket;

      socket.onopen = () => {
        retryMs = 1_000;
        const active = activeRegistrationRef.current;
        if (active) send("scoring", active);
        keepaliveTimer = window.setInterval(() => {
          const registrationId = activeRegistrationRef.current;
          if (registrationId) send("scoring", registrationId);
        }, KEEPALIVE_MS);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as ServerMessage;
          if (message.type === "state") {
            setActiveScorers(
              new Map(
                message.participants.map((participant) => [
                  participant.registrationId,
                  participant.activeScorers,
                ]),
              ),
            );
            setScorerSubjects(
              new Map(
                message.participants
                  .filter((participant) => participant.scorers?.length)
                  .map((participant) => [
                    participant.registrationId,
                    participant.scorers!,
                  ]),
              ),
            );
            return;
          }
          if (message.type === "changed") {
            refreshBoards();
            // Jurors' rows only update on the delayed refresh; a flash now
            // would point at a row that has not changed yet.
            if (organizer) flash(message.registrationId);
            const { actorSubject, code, at } = message;
            if (actorSubject && code && at) {
              setActivity((current) =>
                [
                  {
                    id: ++activitySeq,
                    registrationId: message.registrationId,
                    code,
                    kind: message.kind,
                    actorSubject,
                    actorName: message.actorName ?? null,
                    jurySubject: message.jurySubject ?? null,
                    juryName: message.juryName ?? null,
                    at: new Date(at),
                  },
                  ...current,
                ].slice(0, MAX_ACTIVITY),
              );
            }
            return;
          }
          if (
            message.type !== "scoring" &&
            message.type !== "stop_scoring" &&
            message.type !== "scored"
          ) {
            return;
          }
          setPresence(
            message.registrationId,
            message.activeScorers,
            message.scorers,
          );
          if (message.type === "scored") refreshBoards();
        } catch {
          // Ignore malformed server messages and keep the channel alive.
        }
      };

      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        if (keepaliveTimer !== undefined) window.clearInterval(keepaliveTimer);
        setActiveScorers(new Map());
        setScorerSubjects(new Map());
        if (!cancelled) {
          retryTimer = window.setTimeout(connect, retryMs);
          retryMs = Math.min(retryMs * 2, 15_000);
        }
      };
    };

    void connect();
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      if (keepaliveTimer !== undefined) window.clearInterval(keepaliveTimer);
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      for (const timer of flashTimers.values()) window.clearTimeout(timer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [enabled, organizer, queryClient, send]);

  const startScoring = useCallback(
    (registrationId: string) => {
      const previous = activeRegistrationRef.current;
      if (previous && previous !== registrationId) {
        send("stop_scoring", previous);
      }
      activeRegistrationRef.current = registrationId;
      send("scoring", registrationId);
    },
    [send],
  );

  const stopScoring = useCallback(
    (registrationId: string) => {
      if (activeRegistrationRef.current !== registrationId) return;
      send("stop_scoring", registrationId);
      activeRegistrationRef.current = null;
    },
    [send],
  );

  const markScored = useCallback(
    (registrationId: string) => {
      send("scored", registrationId);
      if (activeRegistrationRef.current === registrationId) {
        activeRegistrationRef.current = null;
      }
    },
    [send],
  );

  return {
    activeScorers,
    scorerSubjects,
    activity,
    flashing,
    startScoring,
    stopScoring,
    markScored,
  };
}
