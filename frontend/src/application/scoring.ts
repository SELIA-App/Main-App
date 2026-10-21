import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScoreInput } from "@/core/entities";
import { getApiAccessToken } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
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

/** The event the scoring module is about, its window state and tabs. */
export function useScoringOverview(enabled = true) {
  return useQuery({
    queryKey: qk.scoringOverview,
    queryFn: () => gateways.scoring.getOverview(),
    enabled,
    // The window opens/closes on its own; re-check now and then.
    refetchInterval: 60_000,
  });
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

type ServerMessage =
  | {
      type: "state";
      participants: { registrationId: string; activeScorers: number }[];
    }
  | {
      type: ScoringSignal;
      registrationId: string;
      activeScorers: number;
    };

const REALTIME_PROTOCOL = "selia-scoring";
const KEEPALIVE_MS = 10_000;

/** Ephemeral collaboration signals for the judge queue. */
export function useScoringRealtime(enabled: boolean) {
  const queryClient = useQueryClient();
  const socketRef = useRef<WebSocket | null>(null);
  const activeRegistrationRef = useRef<string | null>(null);
  const [activeScorers, setActiveScorers] = useState<Map<string, number>>(
    () => new Map(),
  );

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
      return;
    }

    let cancelled = false;
    let retryTimer: number | undefined;
    let keepaliveTimer: number | undefined;
    let retryMs = 1_000;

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
            return;
          }
          if (
            message.type !== "scoring" &&
            message.type !== "stop_scoring" &&
            message.type !== "scored"
          ) {
            return;
          }
          setActiveScorers((current) => {
            const next = new Map(current);
            if (message.activeScorers > 0) {
              next.set(message.registrationId, message.activeScorers);
            } else {
              next.delete(message.registrationId);
            }
            return next;
          });
          if (message.type === "scored") {
            void queryClient.invalidateQueries({ queryKey: qk.scoringBoards });
          }
        } catch {
          // Ignore malformed server messages and keep the channel alive.
        }
      };

      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        if (keepaliveTimer !== undefined) window.clearInterval(keepaliveTimer);
        setActiveScorers(new Map());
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
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [enabled, queryClient, send]);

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

  return { activeScorers, startScoring, stopScoring, markScored };
}
