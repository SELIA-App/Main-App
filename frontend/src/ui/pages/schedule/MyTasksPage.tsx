import { ClipboardList, EyeOff, MapPin } from "lucide-react";
import { useMyTasks } from "@/application/schedule";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { ScheduleDayView, ScheduleMyTask, ScheduleMyTasksDay } from "@/core/entities";
import { dayHeadingOf, timeRangeOf } from "@/lib/scheduleFormat";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { DayTabs } from "@/ui/components/schedule/DayTabs";
import { DayTimeline } from "@/ui/components/schedule/DayTimeline";
import { OverlapWarning } from "@/ui/components/schedule/OverlapWarning";
import { ViewModeToggle } from "@/ui/components/schedule/ViewModeToggle";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScheduleViewMode } from "@/ui/hooks/useScheduleViewMode";
import { useDayTabs } from "@/ui/hooks/useDayTabs";

function TaskCard({ entry }: { entry: ScheduleMyTask }) {
  return (
    <li
      className={cn(
        "space-y-2 rounded-xl border bg-card p-4",
        entry.withdrawn && "opacity-60",
        entry.hidden && !entry.withdrawn && "border-dashed",
      )}
    >
      <p className="text-lg font-black tabular-nums text-primary">
        {timeRangeOf(entry.startTime, entry.endTime)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <h3
          className={cn(
            "break-words text-base font-bold",
            entry.withdrawn && "text-muted-foreground line-through",
          )}
        >
          {entry.title}
        </h3>
        {entry.withdrawn ? <Badge variant="destructive-outline">отпада</Badge> : null}
        {entry.hidden && !entry.withdrawn ? (
          <Badge variant="neutral">
            <EyeOff /> скрит
          </Badge>
        ) : null}
      </div>
      {entry.locationName ? (
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="break-words">{entry.locationName}</span>
        </p>
      ) : null}
      {entry.task ? (
        <p className="whitespace-pre-line break-words rounded-md bg-muted px-3 py-2 text-base">
          <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Моята задача
          </span>
          {entry.task}
        </p>
      ) : null}
      <OverlapWarning overlaps={entry.overlapsWith} />
    </li>
  );
}

/** The day in the shape the timeline draws; the task stands in for the Owners line. */
function timelineDay(day: ScheduleMyTasksDay): ScheduleDayView {
  return {
    date: day.date,
    label: day.dayLabel,
    outOfPeriod: false,
    entries: day.entries.map((task) => ({
      id: task.id,
      date: task.date,
      startTime: task.startTime,
      endTime: task.endTime,
      title: task.title,
      locationId: null,
      locationName: task.locationName,
      audiences: [],
      description: "",
      links: [],
      mark: null,
      withdrawnAt: task.withdrawn ? task.date : null,
      updatedAt: "",
      hidden: task.hidden,
    })),
  };
}

/** „Моите задачи“: the entries I own, by day, built for a phone during the event. */
export function MyTasksPage() {
  const { eventId, isLoading: eventLoading } = useOperationalEvent();
  const tasks = useMyTasks(eventId || undefined);
  const days = (tasks.data?.days ?? []).filter((d) => d.entries.length > 0);
  const dayTabs = useDayTabs(days.map((d) => d.date));
  const day = days.find((d) => d.date === dayTabs.active);
  const view = useScheduleViewMode();
  const tasksById = new Map((day?.entries ?? []).map((t) => [t.id, t]));

  if (eventLoading || tasks.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (!eventId) return <EmptyState title="Събитието не е намерено" />;
  if (tasks.isError || !tasks.data) {
    return (
      <EmptyState
        title="Задачите не могат да се заредят"
        action={
          <Button
            variant="outline"
            className="h-11 sm:h-9"
            onClick={() => void tasks.refetch()}
          >
            Опитай отново
          </Button>
        }
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Моите задачи"
        description="Записите, за които сте отговорник, по дни и по час."
        actions={
          view.isDesktop ? (
            <ViewModeToggle value={view.mode} onChange={view.setMode} />
          ) : undefined
        }
      />
      {day === undefined ? (
        <EmptyState
          icon={ClipboardList}
          title="Нямате задачи"
          description="Още не сте отговорник за никакъв запис в програмата."
        />
      ) : (
        <div className="space-y-4">
          <DayTabs
            days={days.map((d) => ({ date: d.date, label: d.dayLabel }))}
            value={day.date}
            onValueChange={dayTabs.setActive}
          />
          <section aria-label={dayHeadingOf(day.date, day.dayLabel)} className="space-y-3">
            {view.timeline ? (
              <DayTimeline
                day={timelineDay(day)}
                eventId={eventId}
                canEdit={false}
                locked={false}
                detail={(entry) => tasksById.get(entry.id)?.task || null}
                overlaps={(entry) => (tasksById.get(entry.id)?.overlapsWith.length ?? 0) > 0}
              />
            ) : (
              <ul className="space-y-3">
                {day.entries.map((entry) => (
                  <TaskCard key={entry.id} entry={entry} />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
