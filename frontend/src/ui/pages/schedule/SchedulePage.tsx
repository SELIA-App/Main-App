import { useMemo, useState } from "react";
import {
  CalendarClock,
  EyeOff,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Eye,
  Users,
} from "lucide-react";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import {
  usePurgeEntry,
  useRestoreEntry,
  useSchedule,
  useSetDayHidden,
  useSetEntryHidden,
  useWithdrawEntry,
} from "@/application/schedule";
import {
  SCHEDULE_AUDIENCE_LABELS,
  type ScheduleDayView,
  type ScheduleEntryView,
  type ScheduleView,
} from "@/core/entities";
import {
  dayHeadingOf,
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
import { OverlapWarning } from "@/ui/components/schedule/OverlapWarning";
import { OwnersSheet } from "@/ui/components/schedule/OwnersSheet";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useDayTabs } from "@/ui/hooks/useDayTabs";
import { useIsDesktop } from "@/ui/hooks/useIsDesktop";

function dayHeading(day: ScheduleDayView): string {
  return dayHeadingOf(day.date, day.label);
}

function timeRange(entry: ScheduleEntryView): string {
  return timeRangeOf(entry.startTime, entry.endTime);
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
  entriesById,
  onEdit,
  onOwners,
  onToggleHidden,
  onWithdraw,
  onRestore,
  onPurge,
}: {
  entry: ScheduleEntryView;
  canEdit: boolean;
  staff: boolean;
  entriesById: Map<string, ScheduleEntryView>;
  onEdit: () => void;
  onOwners: () => void;
  onToggleHidden: () => void;
  onWithdraw: () => void;
  onRestore: () => void;
  onPurge: () => void;
}) {
  const withdrawn = Boolean(entry.withdrawnAt);
  return (
    <li
      className={cn(
        "rounded-xl border bg-card p-4",
        entry.hidden && !withdrawn && "border-dashed opacity-60",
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
            {entry.audiences.length === 0 ? (
              <Badge variant="outline">Всички</Badge>
            ) : (
              entry.audiences.map((a) => (
                <Badge key={a} variant="outline">
                  {SCHEDULE_AUDIENCE_LABELS[a]}
                </Badge>
              ))
            )}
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

          {staff && entry.notes ? (
            <p className="whitespace-pre-line break-words rounded-md bg-muted px-3 py-2 text-sm">
              <span className="font-medium">Бележки: </span>
              {entry.notes}
            </p>
          ) : null}

          {staff && entry.owners && entry.owners.length > 0 ? (
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              {entry.owners.map((owner) => (
                <li key={owner.subject} className="space-y-1 break-words">
                  <p>
                    <span className="font-medium text-foreground">
                      {ownerName(owner)}
                    </span>
                    {owner.task ? ` · ${owner.task}` : ""}
                  </p>
                  <OverlapWarning
                    overlaps={overlapRefs(owner.overlapsWith, entriesById)}
                  />
                </li>
              ))}
            </ul>
          ) : null}

          {canEdit ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {withdrawn ? (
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
                  <Button variant="outline" className={ACTION} onClick={onOwners}>
                    <Users /> Отговорници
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
                    <Trash2 /> Премахни
                  </Button>
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function ScheduleDays({ schedule, eventId }: { schedule: ScheduleView; eventId: string }) {
  const { canEdit, staff } = schedule;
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
  const [ownersFor, setOwnersFor] = useState<string | null>(null);
  const ownersEntry =
    schedule.days.flatMap((d) => d.entries).find((e) => e.id === ownersFor) ?? null;
  // The timeline needs width: phones and tablets always get the list.
  const isDesktop = useIsDesktop();
  const [viewMode, setViewMode] = useState<"list" | "timeline">("list");
  const timeline = isDesktop && viewMode === "timeline";
  const [toWithdraw, setToWithdraw] = useState<ScheduleEntryView | null>(null);
  const [toPurge, setToPurge] = useState<ScheduleEntryView | null>(null);

  const today = todayInSofia();
  const newEntryDate =
    schedule.period && (today < schedule.period.from || today > schedule.period.to)
      ? schedule.period.from
      : today;

  const dayTabs = useDayTabs(schedule.days.map((d) => d.date));
  const activeDay = schedule.days.find((d) => d.date === dayTabs.active);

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
            {isDesktop ? (
              <div
                role="group"
                aria-label="Изглед"
                className="inline-flex rounded-md border p-0.5"
              >
                {(
                  [
                    ["list", "Списък"],
                    ["timeline", "График"],
                  ] as const
                ).map(([mode, label]) => (
                  <Button
                    key={mode}
                    type="button"
                    size="sm"
                    variant={viewMode === mode ? "secondary" : "ghost"}
                    aria-pressed={viewMode === mode}
                    onClick={() => setViewMode(mode)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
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
          Програмата е скрита: Порталът и журито не виждат нищо. Вие я виждате като
          екип.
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
          <section key={activeDay.date} aria-label={dayHeading(activeDay)} className="space-y-3">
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
                        setDayHidden.mutate({
                          date: activeDay.date,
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
            {timeline ? (
              <DayTimeline
                day={activeDay}
                eventId={eventId}
                canEdit={canEdit}
                locked={schedule.timelineLocked}
                onOpen={(entry) => {
                  if (canEdit) setForm({ entry, date: entry.date });
                }}
              />
            ) : (
              <ul className="space-y-3">
                {activeDay.entries.map((entry) => (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                    canEdit={canEdit}
                    staff={staff}
                    entriesById={entriesById}
                    onEdit={() => setForm({ entry, date: entry.date })}
                    onOwners={() => setOwnersFor(entry.id)}
                    onToggleHidden={() =>
                      setHidden.mutate({ ...target(entry), hidden: !entry.hidden })
                    }
                    onWithdraw={() => setToWithdraw(entry)}
                    onRestore={() => restore.mutate(target(entry))}
                    onPurge={() => setToPurge(entry)}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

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
          <OwnersSheet
            open={ownersEntry !== null}
            onOpenChange={(open) => {
              if (!open) setOwnersFor(null);
            }}
            eventId={eventId}
            entry={ownersEntry}
            entriesById={entriesById}
          />
          <ConfirmDialog
            open={toWithdraw !== null}
            onOpenChange={(open) => {
              if (!open) setToWithdraw(null);
            }}
            title="Да се премахне ли записът?"
            description="Записът остава зачертан като „отпада“, докато мине датата му. Може да се върне."
            confirmLabel="Премахни"
            loading={withdraw.isPending}
            onConfirm={() => {
              if (!toWithdraw) return;
              withdraw.mutate(target(toWithdraw), {
                onSettled: () => setToWithdraw(null),
              });
            }}
          />
          <ConfirmDialog
            open={toPurge !== null}
            onOpenChange={(open) => {
              if (!open) setToPurge(null);
            }}
            title="Да се махне ли окончателно?"
            description="Записът се изтрива завинаги и не може да бъде върнат."
            confirmLabel="Махни окончателно"
            loading={purge.isPending}
            onConfirm={() => {
              if (!toPurge) return;
              purge.mutate(target(toPurge), {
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
