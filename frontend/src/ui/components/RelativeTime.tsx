import { useEffect, useState } from "react";
import { formatRelativeTime, formatSofiaDateTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";

/** How often the relative label is recomputed. */
const TICK_MS = 30_000;

/**
 * A timestamp shown as a compact age („5 мин“, or „преди 5 мин“ with
 * `withPrefix`) that reveals the exact time
 * (`dd.MM.yyyy HH:mm:ss`, Europe/Sofia) on hover. Re-renders on its own every
 * 30 s so the label doesn't go stale on an open page. Renders `—` when absent.
 */
export function RelativeTime({
  value,
  withPrefix = false,
  className,
}: {
  /** ISO-8601 timestamp, as the API delivers it. */
  value: string | null | undefined;
  /** Prefix past times with „преди“. Off by default to save space. */
  withPrefix?: boolean;
  className?: string;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  if (!value) return <span className={className}>—</span>;

  const exact = formatSofiaDateTime(value);
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <time
            dateTime={value}
            aria-label={exact}
            className={cn("cursor-default", className)}
          >
            {formatRelativeTime(value, now, { withPrefix })}
          </time>
        </TooltipTrigger>
        <TooltipContent>{exact}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
