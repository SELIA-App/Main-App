import { useMemo, useState } from "react";
import {
  Ban,
  CalendarClock,
  History,
  EyeOff,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Eye,
  X,
} from "lucide-react";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import {
  usePurgeEntry,
  useRestoreEntry,
  useSchedule,
  useSetDayHidden,
  useSetEntryHidden,
  useWithdrawEntry,
} from "@/application/schedule";
import { useEventTeam } from "@/application/team";
import {
  SCHEDULE_AUDIENCES,
  SCHEDULE_AUDIENCE_LABELS,
  teamMemberName,
  type ScheduleAudience,
  type ScheduleDayView,
  type ScheduleEntryView,
  type ScheduleView,
} from "@/core/entities";
import { entryMatches, type ScheduleFilter, type ScheduleSearch } from "@/lib/scheduleTeam";
import {
  dayHeadingOf,
  entrySummaryOf,
  ownerName,
  overlapRefs,
  timeRangeOf,
  todayInSofia,
} from "@/lib/scheduleFormat";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { DayTabs } from "@/ui/components/schedule/DayTabs";
import { DayTimeline } from "@/ui/components/schedule/DayTimeline";
import { EntryFormSheet } from "@/ui/components/schedule/EntryFormSheet";
import { AudienceBadges, OwnerBadge } from "@/ui/components/AudienceBadge";
import { EntryHistorySheet, LastChange } from "@/ui/components/schedule/EntryHistorySheet";
import { OverlapMark } from "@/ui/components/schedule/OverlapWarning";
import { TeamPanel } from "@/ui/components/schedule/TeamPanel";
import { ViewModeToggle } from "@/ui/components/schedule/ViewModeToggle";
import { Badge } from "@/ui/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScheduleViewMode } from "@/ui/hooks/useScheduleViewMode";
import { useDayTabs } from "@/ui/hooks/useDayTabs";

function dayHeading(day: ScheduleDayView): string {
  return dayHeadingOf(day.date, day.label);
}

function timeRange(entry: ScheduleEntryView): string {
  return timeRangeOf(entry.startTime, entry.endTime);
}

/** When an entry happens, for a confirmation: its day and time. */
function entryWhen(entry: ScheduleEntryView, days: readonly ScheduleDayView[]): string {
  const day = days.find((d) => d.date === entry.date);
  return `${dayHeadingOf(entry.date, day?.label ?? null)}, ${timeRange(entry).toLowerCase()}`;
}

/** Wide enough tap targets on a phone (44px), regular buttons from `sm`. */
const ACTION = "h-11 sm:h-9";

/** Whole-day toggle applies to the live entries; shown "hide" while any is visible. */
function dayHasVisibleEntries(day: ScheduleDayView): boolean {
  return day.entries.some((e) => !e.withdrawnAt && !e.hidden);
}

function EntryCard({
  entry,
  canEdit,
  staff,
  overlapping,
  entriesById,
  onEdit,
  onToggleHidden,
  onWithdraw,
  onRestore,
  onPurge,
  onHistory,
}: {
  entry: ScheduleEntryView;
  canEdit: boolean;
  staff: boolean;
  /** Painted as an Overlap (only whoever edits the Schedule sees them). */
  overlapping: boolean;
  entriesById: Map<string, ScheduleEntryView>;
  onEdit: () => void;
  onToggleHidden: () => void;
  onWithdraw: () => void;
  onRestore: () => void;
  onPurge: () => void;
  onHistory: () => void;
}) {
  const withdrawn = Boolean(entry.withdrawnAt);
  return (
    <li
      className={cn(
        "rounded-xl border bg-card p-4",
        overlapping && !withdrawn && "border-warning bg-warning/10",
        entry.hidden && !withdrawn && "border-dashed opacity-60",
        // Greyed like a withdrawn block on the timeline.
        withdrawn && "bg-muted opacity-60",
      )}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
        <div className="shrink-0 text-sm font-bold tabular-nums text-primary sm:w-28">
          {timeRange(entry)}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={cn(
                "break-words font-bold",
                withdrawn && "text-muted-foreground line-through",
              )}
            >
              {entry.title}
            </h3>
            {withdrawn ? <Badge variant="destructive-outline">отпада</Badge> : null}
            {!withdrawn && entry.mark === "new" ? (
              <Badge variant="success">ново</Badge>
            ) : null}
            {!withdrawn && entry.mark === "changed" ? (
              <Badge variant="warning">променено</Badge>
            ) : null}
            {entry.hidden && !withdrawn ? <Badge variant="neutral">скрит</Badge> : null}
          </div>

          {entry.locationName ? (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-4 shrink-0" />
              <span className="break-words">{entry.locationName}</span>
            </p>
          ) : null}

          <div className="flex flex-wrap gap-1.5">
            <AudienceBadges audiences={entry.audiences} />
          </div>

          {entry.description ? (
            <p className="whitespace-pre-line break-words text-sm">
              {entry.description}
            </p>
          ) : null}

          {entry.links.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {entry.links.map((link) => (
                <li key={link} className="break-all">
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    {link}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}

          {staff && entry.owners && entry.owners.length > 0 ? (
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              {entry.owners.map((owner) => (
                <li
                  key={owner.subject}
                  className="flex flex-wrap items-center gap-x-1.5 gap-y-1 break-words"
                >
                  <OwnerBadge name={ownerName(owner)} />
                  <OverlapMark overlaps={overlapRefs(owner.overlapsWith, entriesById)} />
                  {owner.task ? <span>{owner.task}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}

          {staff ? <LastChange entry={entry} /> : null}

          {staff && entry.notes ? (
            <p className="whitespace-pre-line break-words rounded-md bg-muted px-3 py-2 text-sm">
              <span className="font-medium">Бележки: </span>
              {entry.notes}
            </p>
          ) : null}

          {staff ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {!canEdit ? null : withdrawn ? (
                <>
                  <Button variant="outline" className={ACTION} onClick={onRestore}>
                    <RotateCcw /> Върни
                  </Button>
                  <Button
                    variant="outline"
                    className={cn(ACTION, "text-destructive")}
                    onClick={onPurge}
                  >
                    <Trash2 /> Махни окончателно
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" className={ACTION} onClick={onEdit}>
                    <Pencil /> Редакция
                  </Button>
                  <Button variant="outline" className={ACTION} onClick={onToggleHidden}>
                    {entry.hidden ? <Eye /> : <EyeOff />}
                    {entry.hidden ? "Покажи" : "Скрий"}
                  </Button>
                  <Button
                    variant="outline"
                    className={cn(ACTION, "text-destructive")}
                    onClick={onWithdraw}
                  >
                    <Ban /> Отмени
                  </Button>
                </>
              )}
              <Button variant="ghost" className={ACTION} onClick={onHistory}>
                <History /> История
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

const ALL_AUDIENCES = "all";

/** Staff filter by group; whoever edits the Schedule also by a Team member. */
function FilterBar({
  filter,
  ownerName,
  onChange,
}: {
  filter: ScheduleFilter;
  ownerName: string | null;
  onChange: (patch: ScheduleSearch) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={filter.audience ?? ALL_AUDIENCES}
        onValueChange={(value) =>
          onChange({
            audience: value === ALL_AUDIENCES ? undefined : (value as ScheduleAudience),
          })
        }
      >
        <SelectTrigger aria-label="Група" className="h-11 w-full sm:h-9 sm:w-52">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_AUDIENCES}>Всички групи</SelectItem>
          {SCHEDULE_AUDIENCES.map((audience) => (
            <SelectItem key={audience} value={audience}>
              {SCHEDULE_AUDIENCE_LABELS[audience]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {filter.owner ? (
        <Button
          variant="outline"
          className={ACTION}
          onClick={() => onChange({ owner: undefined })}
          aria-label={`Покажи задачите на всички, не само на ${ownerName ?? "избрания"}`}
        >
          Задачите на {ownerName ?? "избрания"} <X />
        </Button>
      ) : null}
    </div>
  );
}

function ScheduleDays({ schedule, eventId }: { schedule: ScheduleView; eventId: string }) {
  const { canEdit, staff } = schedule;
  const navigate = useNavigate();
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const search = useSearch({ strict: false }) as ScheduleSearch;
  // Only whoever edits the Schedule picks a Team member.
  const filter: ScheduleFilter = staff
    ? { audience: search.audience, owner: canEdit ? search.owner : undefined }
    : {};
  const setFilter = (patch: ScheduleSearch) =>
    void navigate({
      to: "/schedule/$eventSlug",
      params: { eventSlug: eventSlug ?? "" },
      search: { ...search, ...patch },
      replace: true,
    });
  const team = useEventTeam(eventId, canEdit);
  const setHidden = useSetEntryHidden(eventId);
  const setDayHidden = useSetDayHidden(eventId);
  const withdraw = useWithdrawEntry(eventId);
  const restore = useRestoreEntry(eventId);
  const purge = usePurgeEntry(eventId);

  const [form, setForm] = useState<{
    entry: ScheduleEntryView | null;
    date: string;
  } | null>(null);
  const entriesById = useMemo(
    () => new Map(schedule.days.flatMap((d) => d.entries).map((e) => [e.id, e])),
    [schedule.days],
  );
  const view = useScheduleViewMode();
  const [toWithdraw, setToWithdraw] = useState<ScheduleEntryView | null>(null);
  const [toPurge, setToPurge] = useState<ScheduleEntryView | null>(null);
  const [dayToggle, setDayToggle] = useState<{
    date: string;
    heading: string;
    hidden: boolean;
  } | null>(null);
  const [historyOf, setHistoryOf] = useState<string | null>(null);
  const historyEntry =
    schedule.days.flatMap((d) => d.entries).find((e) => e.id === historyOf) ?? null;

  const today = todayInSofia();
  const newEntryDate =
    schedule.period && (today < schedule.period.from || today > schedule.period.to)
      ? schedule.period.from
      : today;

  const dayTabs = useDayTabs(schedule.days.map((d) => d.date));
  const activeDay = schedule.days.find((d) => d.date === dayTabs.active);
  const shown = (activeDay?.entries ?? []).filter((entry) => entryMatches(entry, filter));
  /** Painted as an Overlap: the chosen member's, or anyone's. */
  const overlapping = (entry: ScheduleEntryView) =>
    canEdit &&
    Boolean(
      entry.owners?.some(
        (o) =>
          (!filter.owner || o.subject === filter.owner) && o.overlapsWith.length > 0,
      ),
    );
  const chosen = filter.owner
    ? team.data?.find((member) => member.subject === filter.owner)
    : undefined;
  const ownerLabel = chosen
    ? teamMemberName(chosen)
    : ([...entriesById.values()]
        .flatMap((entry) => entry.owners ?? [])
        .find((owner) => owner.subject === filter.owner)?.name ?? null);

  const target = (e: ScheduleEntryView) => ({
    entryId: e.id,
    expectedUpdatedAt: e.updatedAt,
  });

  return (
    <>
      <PageHeader
        title="Програма"
        badge={
          staff ? (
            schedule.visible ? (
              <Badge variant="success">
                <Eye /> Видима
              </Badge>
            ) : (
              <Badge variant="neutral">
                <EyeOff /> Скрита
              </Badge>
            )
          ) : undefined
        }
        description={
          schedule.period
            ? "Записите се показват по дни; редакциите са видими веднага."
            : "Събитието още няма дати, затова програмата няма период."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {view.isDesktop ? (
              <ViewModeToggle value={view.mode} onChange={view.setMode} />
            ) : null}
            {canEdit ? (
              <Button
                className={ACTION}
                onClick={() => setForm({ entry: null, date: newEntryDate })}
              >
                <Plus /> Нов запис
              </Button>
            ) : null}
          </div>
        }
      />

      {staff && !schedule.visible ? (
        <div className="mb-4 rounded-lg border border-dashed bg-muted/40 px-4 py-3 text-sm">
          Програмата е скрита: Порталът не вижда нищо, а журито вижда само записите
          за жури и за всички. Вие я виждате като екип.
        </div>
      ) : null}

      {activeDay === undefined ? (
        <EmptyState
          icon={CalendarClock}
          title="Няма записи"
          description={
            canEdit
              ? "Добавете първия запис с „Нов запис“."
              : "В програмата още няма записи."
          }
        />
      ) : (
        <div className="space-y-4">
          <DayTabs
            days={schedule.days}
            value={activeDay.date}
            onValueChange={dayTabs.setActive}
          />
          {staff ? (
            <FilterBar filter={filter} ownerName={ownerLabel} onChange={setFilter} />
          ) : null}
          <div
            className={cn(
              "grid gap-4",
              canEdit && "lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start",
            )}
          >
            <section key={activeDay.date} aria-label={dayHeading(activeDay)} className="min-w-0 space-y-3">
              {activeDay.outOfPeriod || canEdit ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {activeDay.outOfPeriod ? (
                    <Badge variant="orange">извън периода</Badge>
                  ) : (
                    <span />
                  )}
                  {canEdit ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="ghost"
                        className={ACTION}
                        onClick={() => setForm({ entry: null, date: activeDay.date })}
                      >
                        <Plus /> Запис
                      </Button>
                      <Button
                        variant="ghost"
                        className={ACTION}
                        disabled={setDayHidden.isPending}
                        onClick={() =>
                          setDayToggle({
                            date: activeDay.date,
                            heading: dayHeading(activeDay),
                            hidden: dayHasVisibleEntries(activeDay),
                          })
                        }
                      >
                        {dayHasVisibleEntries(activeDay) ? <EyeOff /> : <Eye />}
                        {dayHasVisibleEntries(activeDay) ? "Скрий деня" : "Покажи деня"}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {shown.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="Няма записи по избрания филтър"
                  description="Изберете друг ден или махнете филтъра."
                />
              ) : view.timeline ? (
                <DayTimeline
                  day={{ ...activeDay, entries: shown }}
                  eventId={eventId}
                  canEdit={canEdit}
                  locked={schedule.timelineLocked}
                  overlaps={overlapping}
                  onOpen={
                    canEdit ? (entry) => setForm({ entry, date: entry.date }) : undefined
                  }
                />
              ) : (
                <ul className="space-y-3">
                  {shown.map((entry) => (
                    <EntryCard
                      key={entry.id}
                      entry={entry}
                      canEdit={canEdit}
                      staff={staff}
                      overlapping={overlapping(entry)}
                      entriesById={entriesById}
                      onEdit={() => setForm({ entry, date: entry.date })}
                      onToggleHidden={() =>
                        setHidden.mutate({ ...target(entry), hidden: !entry.hidden })
                      }
                      onWithdraw={() => setToWithdraw(entry)}
                      onRestore={() => restore.mutate(target(entry))}
                      onPurge={() => setToPurge(entry)}
                      onHistory={() => setHistoryOf(entry.id)}
                    />
                  ))}
                </ul>
              )}
            </section>
            {canEdit ? (
              // Below the sticky header (h-14); scrolls on its own when taller than the screen.
              <div className="order-first lg:sticky lg:top-18 lg:order-none lg:max-h-[calc(100dvh-5.5rem)] lg:-mx-1 lg:overflow-y-auto lg:px-1 lg:pb-1">
                <TeamPanel
                  eventId={eventId}
                  entries={activeDay.entries}
                  selected={filter.owner}
                  onSelect={(owner) => setFilter({ owner })}
                />
              </div>
            ) : null}
          </div>
        </div>
      )}

      <EntryHistorySheet
        eventId={eventId}
        entry={historyEntry}
        onOpenChange={(open) => {
          if (!open) setHistoryOf(null);
        }}
      />

      {canEdit ? (
        <>
          <EntryFormSheet
            open={form !== null}
            onOpenChange={(open) => {
              if (!open) setForm(null);
            }}
            eventId={eventId}
            schedule={schedule}
            entry={form?.entry}
            defaultDate={form?.date ?? newEntryDate}
            onSaved={dayTabs.setActive}
          />
          <ConfirmDialog
            open={toWithdraw !== null}
            onOpenChange={(open) => {
              if (!open) setToWithdraw(null);
            }}
            title="Да се отмени ли записът?"
            description={
              toWithdraw
                ? `„${toWithdraw.title}“, ${entryWhen(toWithdraw, schedule.days)}. Записът остава в програмата зачертан като „отпада“, докато мине датата му. Може да се върне.`
                : undefined
            }
            confirmLabel="Отмени записа"
            loading={withdraw.isPending}
            onConfirm={() => {
              if (!toWithdraw) return;
              withdraw.mutate(toWithdraw, {
                onSettled: () => setToWithdraw(null),
              });
            }}
          />
          <ConfirmDialog
            open={dayToggle !== null}
            onOpenChange={(open) => {
              if (!open) setDayToggle(null);
            }}
            title={dayToggle?.hidden ? "Да се скрие ли денят?" : "Да се покаже ли денят?"}
            description={
              dayToggle
                ? dayToggle.hidden
                  ? `Всички записи за ${dayToggle.heading} се скриват: Порталът няма да ги вижда, а журито продължава да вижда своите.`
                  : `Всички скрити записи за ${dayToggle.heading} стават видими в Портала, без надпис „ново“.`
                : undefined
            }
            confirmLabel={dayToggle?.hidden ? "Скрий деня" : "Покажи деня"}
            destructive={false}
            loading={setDayHidden.isPending}
            onConfirm={() => {
              if (!dayToggle) return;
              setDayHidden.mutate(
                { date: dayToggle.date, hidden: dayToggle.hidden },
                { onSettled: () => setDayToggle(null) },
              );
            }}
          />
          <ConfirmDialog
            open={toPurge !== null}
            onOpenChange={(open) => {
              if (!open) setToPurge(null);
            }}
            title="Да се махне ли окончателно?"
            description={
              toPurge
                ? `${entrySummaryOf(toPurge, schedule.days)}. Записът се изтрива завинаги и не може да бъде върнат.`
                : undefined
            }
            confirmLabel="Махни окончателно"
            loading={purge.isPending}
            onConfirm={() => {
              if (!toPurge) return;
              purge.mutate(toPurge, {
                onSettled: () => setToPurge(null),
              });
            }}
          />
        </>
      ) : null}
    </>
  );
}

/** The Schedule's day list: Staff see everything, a juror the filtered view. */
export function SchedulePage() {
  const { eventId, isLoading: eventLoading } = useOperationalEvent();
  const schedule = useSchedule(eventId || undefined);

  if (eventLoading || schedule.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (!eventId) {
    return <EmptyState title="Събитието не е намерено" />;
  }
  if (schedule.isError || !schedule.data) {
    return (
      <EmptyState
        title="Програмата не може да се зареди"
        action={
          <Button variant="outline" onClick={() => void schedule.refetch()}>
            Опитай отново
          </Button>
        }
      />
    );
  }
  return <ScheduleDays schedule={schedule.data} eventId={eventId} />;
}
