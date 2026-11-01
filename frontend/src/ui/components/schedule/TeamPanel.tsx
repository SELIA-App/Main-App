import { useMemo, useState } from "react";
import { ChevronDown, TriangleAlert, Users } from "lucide-react";
import { useEventTeam } from "@/application/team";
import { teamMemberName, type ScheduleEntryView } from "@/core/entities";
import { formatDuration } from "@/lib/scheduleFormat";
import {
  barRange,
  clockOf,
  memberLoad,
  sortLoads,
  type BusySegment,
  type TeamSort,
} from "@/lib/scheduleTeam";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/ui/tooltip";

const SORT_KEY = "schedule.teamSort";
const SORTS: Record<TeamSort, string> = {
  tasks: "Брой задачи",
  time: "Заето време",
  name: "Име",
};

function storedSort(): TeamSort {
  try {
    const value = localStorage.getItem(SORT_KEY);
    return value === "time" || value === "name" ? value : "tasks";
  } catch {
    return "tasks";
  }
}

/** The order of the cards, remembered on this device. */
function useTeamSort() {
  const [sort, setSort] = useState<TeamSort>(storedSort);
  return {
    sort,
    setSort: (next: TeamSort) => {
      setSort(next);
      try {
        localStorage.setItem(SORT_KEY, next);
      } catch {
        // Not remembered; the choice still applies now.
      }
    },
  };
}

const tasksLabel = (n: number) => (n === 1 ? "1 задача" : `${n} задачи`);

function segmentLabel(segment: BusySegment, titles: Map<string, string>): string {
  const range = `${clockOf(segment.start)}–${clockOf(segment.end)}`;
  const names = segment.entryIds.map((id) => titles.get(id) ?? "").join(", ");
  return segment.overlap ? `${range} · Застъпване: ${names}` : `${range} · ${names}`;
}

/**
 * The event's team beside the Schedule (`schedule:admin` only): per member the
 * day's Tasks, busy time and a bar of it, Overlaps in red. Picking a card shows
 * only that member's entries; picking it again shows everyone's.
 */
export function TeamPanel({
  eventId,
  entries,
  selected,
  onSelect,
}: {
  eventId: string;
  /** The whole day, before any filter. */
  entries: ScheduleEntryView[];
  selected: string | undefined;
  onSelect: (subject: string | undefined) => void;
}) {
  const team = useEventTeam(eventId);
  const { sort, setSort } = useTeamSort();
  const [open, setOpen] = useState(false);

  const titles = useMemo(() => new Map(entries.map((e) => [e.id, e.title])), [entries]);
  const loads = useMemo(
    () =>
      (team.data ?? []).map((member) => ({
        ...memberLoad(member.subject, entries),
        name: teamMemberName(member),
      })),
    [team.data, entries],
  );
  const rows = useMemo(() => sortLoads(loads, sort), [loads, sort]);
  const range = useMemo(() => barRange(loads), [loads]);
  const span = (range.to - range.from) * 60;

  const body = team.isLoading ? (
    <Skeleton className="h-40 w-full" />
  ) : team.isError ? (
    <p className="text-sm text-destructive" role="alert">
      Екипът не може да се зареди.{" "}
      <button type="button" className="underline" onClick={() => void team.refetch()}>
        Опитай отново
      </button>
    </p>
  ) : rows.length === 0 ? (
    <p className="text-sm text-muted-foreground">
      В екипа още няма никого. Добавя се от „Събития“ → „Екип“.
    </p>
  ) : (
    <ul className="space-y-2">
      {rows.map((row) => {
        const active = row.subject === selected;
        return (
          <li key={row.subject}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? undefined : row.subject)}
              className={cn(
                "w-full space-y-1.5 rounded-xl border bg-card p-3 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring",
                row.overlap && "border-warning bg-warning/10 hover:bg-warning/15",
                active && "ring-2 ring-primary",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words font-bold">{row.name}</span>
                {row.overlap ? (
                  <TriangleAlert
                    className="mt-0.5 size-4 shrink-0 text-warning"
                    aria-label="Има застъпване"
                  />
                ) : null}
              </span>
              <span className="block text-sm tabular-nums text-muted-foreground">
                {row.tasks === 0
                  ? "Няма задачи"
                  : `${tasksLabel(row.tasks)} · ${row.minutes > 0 ? formatDuration(row.minutes) : "без час"}`}
              </span>
              {row.segments.length > 0 ? (
                <span
                  className="relative block h-3 rounded-sm bg-muted"
                  role="img"
                  aria-label={row.segments.map((s) => segmentLabel(s, titles)).join("; ")}
                >
                  {row.segments.map((segment) => (
                    <Tooltip key={`${segment.start}-${segment.end}`}>
                      <TooltipTrigger asChild>
                        <span
                          className={cn(
                            "absolute inset-y-0 rounded-sm",
                            segment.overlap ? "bg-yellow-400 dark:bg-yellow-300" : "bg-primary",
                          )}
                          style={{
                            left: `${((segment.start - range.from * 60) / span) * 100}%`,
                            width: `${((segment.end - segment.start) / span) * 100}%`,
                          }}
                        />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        {segmentLabel(segment, titles)}
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );

  const sortSelect = (
    <Select value={sort} onValueChange={(value) => setSort(value as TeamSort)}>
      <SelectTrigger aria-label="Подредба" className="h-11 w-full sm:h-9 lg:w-auto">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(SORTS) as TeamSort[]).map((key) => (
          <SelectItem key={key} value={key}>
            {SORTS[key]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const rangeNote =
    rows.length > 0 ? (
      <p className="text-xs tabular-nums text-muted-foreground">
        Лентите са от {String(range.from).padStart(2, "0")}:00 до{" "}
        {String(range.to).padStart(2, "0")}:00.
      </p>
    ) : null;

  return (
    <>
      {/* Phone and tablet: a block above the Schedule, closed until opened. */}
      <section className="rounded-xl border bg-card lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2 text-left font-bold"
        >
          <span className="flex items-center gap-2">
            <Users className="size-4" aria-hidden /> Екип ({team.data?.length ?? 0})
          </span>
          <ChevronDown
            className={cn("size-4 transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
        {open ? (
          <div className="space-y-3 px-4 pb-4">
            {sortSelect}
            {rangeNote}
            {body}
          </div>
        ) : null}
      </section>

      {/* Desktop: a column on the right. */}
      <aside aria-label="Екип" className="hidden space-y-3 lg:block">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold">
            <Users className="size-4" aria-hidden /> Екип ({team.data?.length ?? 0})
          </h2>
          {sortSelect}
        </div>
        {rangeNote}
        {body}
      </aside>
    </>
  );
}
