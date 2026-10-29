import { useMemo, useState } from "react";
import { Gauge } from "lucide-react";
import { useSchedule, useWorkload } from "@/application/schedule";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  ScheduleBusyInterval,
  ScheduleEntryView,
  ScheduleWorkloadOwner,
} from "@/core/entities";
import { dayHeadingOf, formatDuration } from "@/lib/scheduleFormat";
import { toMinutes } from "@/lib/scheduleTimeline";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { UNKNOWN_OWNER } from "@/ui/components/schedule/OwnersSheet";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";

/** The hours the bars show: 08–20 at least, wider when someone works outside. */
function barRange(owners: ScheduleWorkloadOwner[], date: string) {
  let from = 8;
  let to = 20;
  for (const owner of owners) {
    for (const interval of owner.days.find((d) => d.date === date)?.intervals ?? []) {
      from = Math.min(from, Math.floor(toMinutes(interval.start) / 60));
      to = Math.max(to, Math.ceil(toMinutes(interval.end) / 60));
    }
  }
  return { from, to };
}

function intervalTitles(
  interval: ScheduleBusyInterval,
  entries: Map<string, ScheduleEntryView>,
): string {
  return interval.entryIds
    .map((id) => entries.get(id)?.title)
    .filter(Boolean)
    .join(", ");
}

function OwnerRow({
  owner,
  date,
  range,
  entries,
}: {
  owner: ScheduleWorkloadOwner;
  date: string;
  range: { from: number; to: number };
  entries: Map<string, ScheduleEntryView>;
}) {
  const day = owner.days.find((d) => d.date === date);
  const intervals = day?.intervals ?? [];
  const total = day?.totalMinutes ?? 0;
  const span = (range.to - range.from) * 60;
  const name = owner.name ?? UNKNOWN_OWNER;

  return (
    <li className="space-y-2 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 break-words font-bold">{name}</h3>
        <p className="text-sm font-bold tabular-nums text-primary">
          {total > 0 ? formatDuration(total) : "Свободен"}
        </p>
      </div>

      {/* Desktop: one bar per Owner, busy intervals laid on the day's hours. */}
      <div className="hidden md:block">
        <div
          className="relative h-6 rounded-md bg-muted"
          role="img"
          aria-label={
            intervals.length === 0
              ? `${name}: свободен`
              : `${name}: ${intervals.map((i) => `${i.start}–${i.end}`).join(", ")}`
          }
        >
          {intervals.map((interval) => {
            const start = toMinutes(interval.start) - range.from * 60;
            const end = toMinutes(interval.end) - range.from * 60;
            return (
              <div
                key={`${interval.start}-${interval.end}`}
                className="absolute inset-y-0 rounded-sm bg-primary"
                style={{
                  left: `${(start / span) * 100}%`,
                  width: `${((end - start) / span) * 100}%`,
                }}
                title={`${interval.start}–${interval.end} · ${intervalTitles(interval, entries)}`}
              />
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground">
          <span>{String(range.from).padStart(2, "0")}:00</span>
          <span>{String(range.to).padStart(2, "0")}:00</span>
        </div>
      </div>

      {/* Phone: the same intervals as a list. */}
      <ul className="space-y-1 text-sm md:hidden">
        {intervals.length === 0 ? (
          <li className="text-muted-foreground">Няма записи този ден.</li>
        ) : (
          intervals.map((interval) => (
            <li key={`${interval.start}-${interval.end}`} className="break-words">
              <span className="font-bold tabular-nums">
                {interval.start}–{interval.end}
              </span>
              <span className="text-muted-foreground">
                {" · "}
                {intervalTitles(interval, entries)}
              </span>
            </li>
          ))
        )}
      </ul>
    </li>
  );
}

/** „Заетост“: per Owner, the day's total time and busy intervals. */
export function WorkloadPage() {
  const { eventId, isLoading: eventLoading } = useOperationalEvent();
  const schedule = useSchedule(eventId || undefined);
  const days = useMemo(() => schedule.data?.days ?? [], [schedule.data]);
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked && days.some((d) => d.date === picked) ? picked : (days[0]?.date ?? "");
  const workload = useWorkload(eventId || undefined, date || undefined);

  const entries = useMemo(
    () => new Map(days.flatMap((d) => d.entries).map((e) => [e.id, e])),
    [days],
  );
  const owners = useMemo(() => workload.data?.owners ?? [], [workload.data]);
  const range = useMemo(() => barRange(owners, date), [owners, date]);

  if (eventLoading || schedule.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (!eventId) return <EmptyState title="Събитието не е намерено" />;

  const active = owners
    .filter((o) => (o.days.find((d) => d.date === date)?.totalMinutes ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.days.find((d) => d.date === date)?.totalMinutes ?? 0) -
        (a.days.find((d) => d.date === date)?.totalMinutes ?? 0),
    );

  return (
    <>
      <PageHeader
        title="Заетост"
        description="Колко време е ангажиран всеки отговорник. Застъпващите се записи се броят веднъж."
      />
      {days.length === 0 ? (
        <EmptyState
          icon={Gauge}
          title="Няма записи"
          description="В програмата още няма записи."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid max-w-sm gap-1.5">
            <Label htmlFor="workload-day">Ден</Label>
            <Select value={date} onValueChange={setPicked}>
              <SelectTrigger id="workload-day" className="h-11 w-full sm:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {days.map((day) => (
                  <SelectItem key={day.date} value={day.date}>
                    {dayHeadingOf(day.date, day.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {workload.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : workload.isError ? (
            <EmptyState title="Заетостта не може да се зареди" />
          ) : active.length === 0 ? (
            <EmptyState
              icon={Gauge}
              title="Няма ангажирани отговорници"
              description="Никой отговорник няма записи в избрания ден."
            />
          ) : (
            <ul className="space-y-3">
              {active.map((owner) => (
                <OwnerRow
                  key={owner.subject}
                  owner={owner}
                  date={date}
                  range={range}
                  entries={entries}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
