import { CountdownRing } from "@/ui/components/CountdownRing";
import { LIVE_HIGHLIGHT_MS } from "@/ui/hooks/useLiveHighlight";

/**
 * Beside the name of a row another desk changed so that it no longer matches
 * the filters: counts down to when it leaves the screen.
 */
export function LeavingRing({ startedAt }: { startedAt: number }) {
  return (
    <span
      role="img"
      aria-label="Ще изчезне, защото вече не отговаря на филтъра"
      className="inline-flex shrink-0 text-[var(--warning)]"
    >
      <CountdownRing
        key={startedAt}
        startedAt={startedAt}
        durationMs={LIVE_HIGHLIGHT_MS}
        className="size-4"
      />
    </span>
  );
}
