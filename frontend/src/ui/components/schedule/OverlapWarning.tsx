import { TriangleAlert } from "lucide-react";
import type { ScheduleOverlapRef } from "@/core/entities";
import { timeRangeOf } from "@/lib/scheduleFormat";
import { cn } from "@/lib/utils";

/** „Застъпване с: Откриване 10:00–11:00“ for each entry the Owner is also on. */
function overlapLabel(overlap: ScheduleOverlapRef): string {
  return `${overlap.title} ${timeRangeOf(overlap.startTime, overlap.endTime)}`;
}

/** An amber warning that an Owner is booked on two entries at once. */
export function OverlapWarning({
  overlaps,
  className,
}: {
  overlaps: ScheduleOverlapRef[];
  className?: string;
}) {
  if (overlaps.length === 0) return null;
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning/15 px-2.5 py-1.5 text-sm text-foreground",
        className,
      )}
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span className="min-w-0 break-words">
        <span className="font-medium">Застъпване с: </span>
        {overlaps.map(overlapLabel).join(", ")}
      </span>
    </p>
  );
}
