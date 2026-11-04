import { useState } from "react";

/** The ring's circumference: radius 8 in a 20×20 box. */
const RING = 2 * Math.PI * 8;

/**
 * A ring emptying clockwise from the top over `durationMs` from `startedAt`,
 * in the current text colour: time left, without numbers. It starts as far
 * in as the time already gone; that point is fixed when it mounts, since
 * recomputing it on a re-render would push the running animation ahead. Give
 * it a new `key` to start again.
 */
export function CountdownRing({
  startedAt,
  durationMs,
  className,
}: {
  startedAt: number;
  durationMs: number;
  className?: string;
}) {
  const [delay] = useState(() => startedAt - Date.now());
  return (
    <svg viewBox="0 0 20 20" className={`-rotate-90 ${className ?? ""}`} aria-hidden>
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
          animationDuration: `${durationMs}ms`,
          animationDelay: `${delay}ms`,
        }}
      />
    </svg>
  );
}
