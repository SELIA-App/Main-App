import { useState, type ReactNode } from "react";
import { Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import { toast } from "sonner";
import { useAdminEvents } from "@/application/events";
import {
  useCopySchedule,
  useCopySource,
  useExportSchedule,
  useSchedule,
  useUpdateSchedule,
} from "@/application/schedule";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type { ScheduleCopySourceEntry } from "@/core/entities";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { EmptyState } from "@/ui/components/ui/empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";

/** What a setting is now (the badge) and what its button will do. */
interface SettingState {
  badge: ReactNode;
  badgeVariant: "success" | "warning" | "neutral";
  action: ReactNode;
  actionClassName?: string;
  actionVariant: "default" | "outline";
}

function Setting({
  label,
  description,
  state,
  disabled,
  onToggle,
}: {
  label: string;
  description: string;
  state: SettingState;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{label}</span>
          <Badge variant={state.badgeVariant}>{state.badge}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Button
        variant={state.actionVariant}
        className={cn("h-11 shrink-0 sm:h-9", state.actionClassName)}
        disabled={disabled}
        onClick={onToggle}
      >
        {state.action}
      </Button>
    </div>
  );
}

const VISIBLE: SettingState = {
  badge: (
    <>
      <Eye /> Видима
    </>
  ),
  badgeVariant: "success",
  action: (
    <>
      <EyeOff /> Скрий програмата
    </>
  ),
  actionVariant: "outline",
  actionClassName: "text-destructive hover:text-destructive",
};

const HIDDEN: SettingState = {
  badge: (
    <>
      <EyeOff /> Скрита
    </>
  ),
  badgeVariant: "neutral",
  action: (
    <>
      <Eye /> Покажи програмата
    </>
  ),
  actionVariant: "default",
  actionClassName: "bg-[var(--success)] text-white hover:bg-[var(--success)]/90",
};

const LOCKED: SettingState = {
  badge: (
    <>
      <Lock /> Заключена
    </>
  ),
  badgeVariant: "warning",
  action: (
    <>
      <LockOpen /> Отключи
    </>
  ),
  actionVariant: "outline",
};

const UNLOCKED: SettingState = {
  badge: (
    <>
      <LockOpen /> Отключена
    </>
  ),
  badgeVariant: "neutral",
  action: (
    <>
      <Lock /> Заключи
    </>
  ),
  actionVariant: "default",
};

/** Entries grouped by their date, in the order the API sent them. */
function groupByDate(entries: ScheduleCopySourceEntry[]) {
  const groups = new Map<string, ScheduleCopySourceEntry[]>();
  for (const entry of entries) {
    groups.set(entry.date, [...(groups.get(entry.date) ?? []), entry]);
  }
  return [...groups];
}

function dayTitle(date: string, dayLabel: string | null): string {
  const weekday = new Date(`${date}T00:00:00`).toLocaleDateString("bg-BG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return dayLabel ? `${dayLabel} · ${weekday}` : weekday;
}

const toggled = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

/** Copy from another event: pick the source, then the entries and Locations to add. */
function CopySection({ eventId }: { eventId: string }) {
  const events = useAdminEvents();
  const [sourceId, setSourceId] = useState("");
  const [entryIds, setEntryIds] = useState<string[]>([]);
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const source = useCopySource(eventId, sourceId || undefined);
  const copy = useCopySchedule(eventId);

  const others = (events.data ?? []).filter((event) => event.id !== eventId);
  const groups = groupByDate(source.data?.entries ?? []);
  const total = entryIds.length + locationIds.length;

  const pickSource = (value: string) => {
    setSourceId(value);
    setEntryIds([]);
    setLocationIds([]);
  };

  /** Selects every entry of the day, or clears the day if all are selected. */
  const toggleDay = (entries: ScheduleCopySourceEntry[]) => {
    const ids = entries.map((entry) => entry.id);
    const allChosen = ids.every((id) => entryIds.includes(id));
    setEntryIds(
      allChosen
        ? entryIds.filter((id) => !ids.includes(id))
        : [...new Set([...entryIds, ...ids])],
    );
  };

  const confirmCopy = () =>
    copy.mutate(
      { sourceEventId: sourceId, entryIds, locationIds },
      {
        onSuccess: (result) => {
          toast.success(
            `Копирани записи: ${result.entries}. Нови места: ${result.locations}.`,
          );
          setEntryIds([]);
          setLocationIds([]);
          setConfirmOpen(false);
        },
        onSettled: () => setConfirmOpen(false),
      },
    );

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <div className="space-y-1">
        <h2 className="font-bold">Копирай от друго събитие</h2>
        <p className="text-sm text-muted-foreground">
          Копирането само добавя. Записите влизат скрити и без отговорници, а
          местата се добавят, ако ги няма (по име).
        </p>
      </div>

      <Select value={sourceId} onValueChange={pickSource} disabled={others.length === 0}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Избери събитие" />
        </SelectTrigger>
        <SelectContent>
          {others.map((event) => (
            <SelectItem key={event.id} value={event.id}>
              {event.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {others.length === 0 && !events.isLoading ? (
        <p className="text-sm text-muted-foreground">Няма други събития.</p>
      ) : null}

      {sourceId && source.isLoading ? <Skeleton className="h-32 w-full" /> : null}

      {sourceId && source.data ? (
        <div className="space-y-5">
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">В това събитие няма записи.</p>
          ) : null}

          {groups.map(([date, entries]) => {
            const allChosen = entries.every((entry) => entryIds.includes(entry.id));
            return (
              <div key={date} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">
                    {dayTitle(date, entries[0].dayLabel)}
                  </h3>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11 sm:min-h-8"
                    onClick={() => toggleDay(entries)}
                  >
                    {allChosen ? "Махни избора" : "Избери всички"}
                  </Button>
                </div>
                {entries.map((entry) => (
                  <label
                    key={entry.id}
                    className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3"
                  >
                    <Checkbox
                      className="mt-0.5"
                      checked={entryIds.includes(entry.id)}
                      onCheckedChange={() =>
                        setEntryIds((list) => toggled(list, entry.id))
                      }
                    />
                    <span className="min-w-0">
                      <span className="block font-medium break-words">
                        {entry.startTime
                          ? `${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ""} · `
                          : ""}
                        {entry.title}
                      </span>
                      {entry.locationName ? (
                        <span className="block text-sm text-muted-foreground">
                          {entry.locationName}
                        </span>
                      ) : null}
                    </span>
                  </label>
                ))}
              </div>
            );
          })}

          {source.data.locations.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Места</h3>
              {source.data.locations.map((location) => (
                <label
                  key={location.id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3"
                >
                  <Checkbox
                    checked={locationIds.includes(location.id)}
                    onCheckedChange={() =>
                      setLocationIds((list) => toggled(list, location.id))
                    }
                  />
                  <span className="min-w-0 break-words">{location.name}</span>
                </label>
              ))}
            </div>
          ) : null}

          <Button
            type="button"
            className="min-h-11 w-full sm:w-auto"
            disabled={total === 0 || copy.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            Копирай ({total})
          </Button>
        </div>
      ) : null}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Копиране на програма</AlertDialogTitle>
            <AlertDialogDescription>
              Ще се копират {entryIds.length} записа и {locationIds.length} места.
              Записите влизат скрити и без отговорници, а датите се преместват според
              началото на събитието. Нищо в това събитие не се променя.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Отказ</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={confirmCopy}>
              Копирай
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/** Saves the Excel file the browser receives (the same way the other exports do). */
function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function ExportSection({ eventId, filename }: { eventId: string; filename: string }) {
  const exportExcel = useExportSchedule(eventId);

  const onExport = async () => {
    try {
      downloadBlob(filename, await exportExcel.mutateAsync());
    } catch {
      // Reported by the hook.
    }
  };

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="space-y-1">
        <h2 className="font-bold">Excel</h2>
        <p className="text-sm text-muted-foreground">
          Всички записи по дати и часове, включително скритите и отпадналите.
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-full sm:w-auto"
        disabled={exportExcel.isPending}
        onClick={onExport}
      >
        Изтегли Excel
      </Button>
    </section>
  );
}

/** The Schedule's two shared switches, the copy from another event and the Excel export. */
export function ScheduleSettingsPage() {
  const { eventId, eventSlug, isLoading: eventLoading } = useOperationalEvent();
  const schedule = useSchedule(eventId || undefined);
  const update = useUpdateSchedule(eventId);
  const events = useAdminEvents();

  if (eventLoading || schedule.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (!eventId || !schedule.data) {
    return <EmptyState title="Настройките не могат да се заредят" />;
  }
  const { visible, timelineLocked, canEdit } = schedule.data;
  const disabled = !canEdit || update.isPending;
  const slug = events.data?.find((event) => event.id === eventId)?.slug ?? eventSlug;

  return (
    <>
      <PageHeader title="Настройки" description="Важат за цялата програма на събитието." />
      <div className="space-y-3">
        <Setting
          label="Видимост на програмата"
          description="Скритата програма не се вижда в Портала. Журито вижда винаги записите за жури и за всички, а екипът — цялата програма."
          state={visible ? VISIBLE : HIDDEN}
          disabled={disabled}
          onToggle={() => update.mutate({ visible: !visible })}
        />
        <Setting
          label="Времева линия"
          description="В заключената линия записите не се местят с влачене. Редакцията през формата остава възможна."
          state={timelineLocked ? LOCKED : UNLOCKED}
          disabled={disabled}
          onToggle={() => update.mutate({ timelineLocked: !timelineLocked })}
        />
        {!canEdit ? (
          <p className="text-sm text-muted-foreground">
            Нямате право да променяте настройките.
          </p>
        ) : null}
      </div>

      <div className="mt-6 space-y-3">
        {canEdit ? <CopySection eventId={eventId} /> : null}
        <ExportSection eventId={eventId} filename={`programa-${slug}.xlsx`} />
      </div>
    </>
  );
}
