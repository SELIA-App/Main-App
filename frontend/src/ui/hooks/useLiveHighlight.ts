import { useCallback, useEffect, useRef, useState } from "react";
import { LIVE_POLL_MS } from "@/application/liveChanges";

/**
 * How long a row another desk changed stays highlighted (and, if it no longer
 * matches the filters, on screen): half the poll, so it is gone before the
 * next one. The `live-highlight*` animations in index.css last as long.
 */
export const LIVE_HIGHLIGHT_MS = LIVE_POLL_MS / 2;

/**
 * Rows another desk just changed: each is highlighted for a few seconds. One
 * that was on screen when it changed stays there while highlighted (`kept`),
 * even if it no longer matches the page's filters, so nothing vanishes under
 * the user's finger; then the filters apply again. One that newly matches the
 * filters shows at once, highlighted. The page reports what is on screen with
 * `setVisible`.
 */
export function useLiveHighlight() {
  /** Row id → when its highlight ends. */
  const until = useRef(new Map<string, number>());
  const keptIds = useRef(new Set<string>());
  const visible = useRef<ReadonlySet<string>>(new Set());
  const [, rerender] = useState(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const highlight = useCallback((ids: string[]) => {
    const end = Date.now() + LIVE_HIGHLIGHT_MS;
    for (const id of ids) {
      until.current.set(id, end);
      if (visible.current.has(id)) keptIds.current.add(id);
    }
    rerender((n) => n + 1);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      for (const id of ids) {
        // Ends unless highlighted again since. Compared by this highlight's
        // own end, not the clock: a timer may fire a millisecond before
        // `Date.now()` reaches it, which used to leave the row kept on screen
        // (past its filters) for good.
        if (until.current.get(id) === end) {
          until.current.delete(id);
          keptIds.current.delete(id);
        }
      }
      rerender((n) => n + 1);
    }, LIVE_HIGHLIGHT_MS);
    timers.current.add(timer);
  }, []);

  const setVisible = useCallback((ids: Iterable<string>) => {
    visible.current = new Set(ids);
  }, []);

  return {
    isHighlighted: (id: string) => until.current.has(id),
    /** When the row's highlight began (ms), for a countdown to its end. */
    startedAt: (id: string) => (until.current.get(id) ?? 0) - LIVE_HIGHLIGHT_MS,
    isKept: (id: string) => keptIds.current.has(id),
    highlight,
    setVisible,
  };
}
