import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type {
  ScoreInput,
  ScoringActivityDto,
  ScoringBoard,
  ScoringBoardParticipant,
} from "@/core/entities";
import { gateways } from "@/services/container";
import { mergeActivity, mergeBoardChanges } from "@/ui/lib/scoringBoard";
import { type LiveStatus, useLiveChanges } from "./liveChanges";
import { useCategories } from "./events";
import { canScore, canWatchAllScoring, useMe } from "./me";
import { refetchWhenOverdue } from "./polling";
import { qk } from "./queryKeys";

/** The jury member's scoring context for one registration (criteria + own values). */
export function useScoringContext(
  registrationId: string | undefined,
  enabled = true,
  categoryId?: string,
) {
  return useQuery({
    queryKey: qk.scoringContext(registrationId ?? "", categoryId),
    queryFn: () => gateways.scoring.getContext(registrationId!, categoryId),
    enabled: Boolean(registrationId) && enabled,
  });
}

/** Save per-criterion values as a draft, then refresh the context. */
export function useSubmitScores(registrationId: string, categoryId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scores: ScoreInput[]) =>
      gateways.scoring.submit(registrationId, scores),
    // Not awaited: the caller goes on as soon as the server has saved.
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.scoringContext(registrationId, categoryId),
      });
    },
  });
}

/** Correct the caller's own finished scores, then refresh the context and boards. */
export function useCorrectMyScores(registrationId: string, categoryId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scores: ScoreInput[]) =>
      gateways.scoring.correctMine(registrationId, scores),
    // Not awaited: the sheet closes as soon as the server has saved.
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.scoringContext(registrationId, categoryId),
      });
      void qc.invalidateQueries({ queryKey: qk.scoringBoards });
    },
  });
}

/** Mark the caller's scoring complete, then refresh the context. */
export function useFinishScores(registrationId: string, categoryId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => gateways.scoring.finish(registrationId, categoryId),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: qk.scoringContext(registrationId, categoryId),
      });
      qc.invalidateQueries({ queryKey: qk.scoringBoards });
    },
  });
}

/** The selected event's window state and the caller's tabs. */
export function useScoringOverview(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.scoringOverview(eventId ?? ""),
    queryFn: () => gateways.scoring.getOverview(eventId!),
    enabled: Boolean(eventId) && enabled,
    // The window opens/closes on its own; re-check now and then.
    refetchInterval: 60_000,
    refetchOnWindowFocus: refetchWhenOverdue(60_000),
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
  });
}

/**
 * The scoring admin marks a participant's work turned in from the board (the
 * same marker as „Предадени работи“; jurors never mark it).
 */
export function useMarkTurnedIn(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { registrationId: string; categoryId?: string }) =>
      gateways.registrations.setTurnedIn(
        input.registrationId,
        true,
        input.categoryId,
      ),
    onSuccess: (_result, { registrationId }) => {
      qc.invalidateQueries({ queryKey: qk.scoringBoards });
      qc.invalidateQueries({ queryKey: qk.turnIns(eventId) });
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
    // Not awaited: the sheet closes as soon as the server has saved.
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.scoringBoards });
    },
  });
}

export type { ScoringChangeKind } from "@/core/entities";

/** One change as organizers see it on the live activity feed. */
export interface ScoringActivity extends Omit<ScoringActivityDto, "at"> {
  at: Date;
}

const MAX_ACTIVITY = 50;

type BoardScope = {
  eventId: string;
  categoryId: string;
  subcategoryId: string | null;
};

type PolledItem =
  | { type: "row"; row: ScoringBoardParticipant }
  | { type: "removed"; registrationId: string }
  | { type: "activity"; item: ScoringActivityDto };

/**
 * Keeps the open scoring board current by polling, as the other desks do:
 * the rows others changed are put in place and passed to `onChanged`; a row
 * the board lacks or no longer lists reloads it. Organizers also get the
 * „Активност на живо“ feed, from the moment the board was opened.
 */
export function useScoringBoardLiveChanges(
  scope: BoardScope | undefined,
  enabled: boolean,
  { onChanged }: { onChanged?: (registrationIds: string[]) => void } = {},
): { status: LiveStatus; activity: ScoringActivity[] } {
  const qc = useQueryClient();
  const key = qk.scoringBoard(
    scope?.eventId ?? "",
    scope?.categoryId ?? "",
    scope?.subcategoryId ?? null,
  );
  const [feed, setFeed] = useState<{ key: string; items: ScoringActivity[] }>(
    { key: "", items: [] },
  );
  const feedKey = JSON.stringify(key);

  const status = useLiveChanges<PolledItem>({
    key,
    enabled: enabled && Boolean(scope),
    fetch: async (since) => {
      const { cursor, changes, removed, activity } =
        await gateways.scoring.boardChanges(
          scope!.eventId,
          scope!.categoryId,
          scope!.subcategoryId,
          since,
        );
      return {
        cursor,
        changes: [
          ...changes.map((row) => ({ type: "row" as const, row })),
          ...removed.map((registrationId) => ({
            type: "removed" as const,
            registrationId,
          })),
          ...activity.map((item) => ({ type: "activity" as const, item })),
        ],
      };
    },
    apply: (items) => {
      const polled = items.flatMap((i) =>
        i.type === "activity" ? [{ ...i.item, at: new Date(i.item.at) }] : [],
      );
      if (polled.length > 0) {
        setFeed((current) => ({
          key: feedKey,
          items: mergeActivity(
            current.key === feedKey ? current.items : [],
            polled,
            MAX_ACTIVITY,
          ),
        }));
      }
      const board = qc.getQueryData<ScoringBoard>(key);
      if (!board) return;
      const merged = mergeBoardChanges(
        board,
        items.flatMap((i) => (i.type === "row" ? [i.row] : [])),
        items.flatMap((i) => (i.type === "removed" ? [i.registrationId] : [])),
      );
      if (merged.reload) {
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return;
      }
      if (merged.changed.length === 0) return;
      qc.setQueryData(key, merged.board);
      onChanged?.(merged.changed);
    },
  });

  return { status, activity: feed.key === feedKey ? feed.items : [] };
}
