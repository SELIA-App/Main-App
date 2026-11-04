import { useState } from "react";
import type { LiveStatus } from "@/application/liveChanges";
import { formatSofiaTime } from "@/lib/datetime";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/components/ui/popover";

/** The ring's circumference: radius 8 in a 20×20 box. */
const RING = 2 * Math.PI * 8;

/**
 * How fresh a desk's polled data is, without numbers: a ring that empties
 * until the next refresh, and chasing dots while one runs. Hovering (tapping
 * on a phone) shows when the data is from and when it is refreshed next.
 */
export function LiveRefreshIndicator({ status }: { status: LiveStatus }) {
  const [open, setOpen] = useState(false);
  const { updatedAt, fetching, failed, intervalMs } = status;
  const loading = fetching || updatedAt === 0;
  const iso = (ms: number) => new Date(ms).toISOString();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Обновяване на данните"
          // A glance aid, not a control: kept out of the Tab order.
          tabIndex={-1}
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          // Not in the Tab order, so no focus ring either: a tap or click
          // focuses it, and the browser's ring would stay drawn round it.
          className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:bg-muted ${failed ? "text-destructive" : "text-primary"}`}
        >
          {loading ? (
            <span className="dot-chase" aria-hidden>
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} />
              ))}
            </span>
          ) : (
            // A new ring per refresh.
            <TimerRing key={updatedAt} updatedAt={updatedAt} intervalMs={intervalMs} />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        className="w-auto space-y-0.5 px-3 py-2 text-xs"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {updatedAt === 0 ? (
          <p>Данните се зареждат…</p>
        ) : (
          <>
            <p>
              Данни от <span className="font-semibold tabular-nums">{formatSofiaTime(iso(updatedAt))}</span>
            </p>
            <p>
              {fetching ? (
                "Обновява се сега"
              ) : (
                <>
                  Следващо обновяване в{" "}
                  <span className="font-semibold tabular-nums">
                    {formatSofiaTime(iso(updatedAt + intervalMs))}
                  </span>
                </>
              )}
            </p>
            {failed ? (
              <p className="text-destructive">Последното обновяване не успя.</p>
            ) : null}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Empties clockwise from the top over `intervalMs`, started as far in as the
 * time already gone. That point is fixed when the ring mounts: recomputing it
 * on a re-render (opening the popover) would push a running animation ahead.
 */
function TimerRing({ updatedAt, intervalMs }: { updatedAt: number; intervalMs: number }) {
  const [delay] = useState(() => updatedAt - Date.now());
  return (
    <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden>
      <circle cx="10" cy="10" r="8" fill="none" stroke="var(--border)" strokeWidth="2.5" />
      <circle
        cx="10"
        cy="10"
        r="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={RING}
        className="timer-ring"
        style={{
          ["--ring" as string]: RING,
          animationDuration: `${intervalMs}ms`,
          animationDelay: `${delay}ms`,
        }}
      />
    </svg>
  );
}
