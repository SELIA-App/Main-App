import { useEffect, useMemo, useState } from "react";
import { Ban, History, RotateCcw, Users } from "lucide-react";
import { toast } from "sonner";
import {
  ENTRY_CONFLICT_MESSAGE,
  issueMessages,
  useRestoreEntry,
  useSaveEntry,
  useWithdrawEntry,
} from "@/application/schedule";
import {
  SCHEDULE_AUDIENCES,
  SCHEDULE_AUDIENCE_LABELS,
  SCHEDULE_LIMITS,
  type ScheduleAudience,
  type ScheduleEntryInput,
  type ScheduleEntryView,
  type ScheduleView,
} from "@/core/entities";
import { ownerName } from "@/lib/scheduleFormat";
import { cn } from "@/lib/utils";
import { ApiError } from "@/infrastructure/http/apiClient";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { OwnerBadge } from "@/ui/components/AudienceBadge";
import { EntryHistorySheet, LastChange } from "@/ui/components/schedule/EntryHistorySheet";
import { OwnersSheet } from "@/ui/components/schedule/OwnersSheet";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { Textarea } from "@/ui/components/ui/textarea";

const NO_LOCATION = "none";

interface FormState {
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  locationId: string;
  audiences: ScheduleAudience[];
  description: string;
  notes: string;
  /** One link per line. */
  links: string;
}

type Errors = Partial<Record<keyof FormState, string>>;

function toState(
  entry: ScheduleEntryView | null | undefined,
  defaultDate: string,
): FormState {
  return {
    date: entry?.date ?? defaultDate,
    startTime: entry?.startTime ?? "",
    endTime: entry?.endTime ?? "",
    title: entry?.title ?? "",
    locationId: entry?.locationId ?? NO_LOCATION,
    audiences: entry?.audiences ?? [],
    description: entry?.description ?? "",
    notes: entry?.notes ?? "",
    links: (entry?.links ?? []).join("\n"),
  };
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

const linkLines = (links: string) =>
  links
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Mirrors the backend's entry body schemas (`createScheduleEntryBodySchema`). */
function validate(
  state: FormState,
  period: ScheduleView["period"],
  originalDate: string | undefined,
): Errors {
  const errors: Errors = {};
  if (!state.date) errors.date = "Изберете дата";
  else if (
    period &&
    state.date !== originalDate &&
    (state.date < period.from || state.date > period.to)
  ) {
    errors.date = "Датата е извън периода на програмата";
  }
  if (state.startTime && !CLOCK.test(state.startTime))
    errors.startTime = "Часът трябва да е във формат ЧЧ:ММ";
  if (state.endTime && !CLOCK.test(state.endTime))
    errors.endTime = "Часът трябва да е във формат ЧЧ:ММ";
  if (state.endTime && !errors.endTime) {
    if (!state.startTime) errors.endTime = "Начало е нужно, ако има край";
    else if (state.endTime <= state.startTime)
      errors.endTime = "Краят трябва да е след началото";
  }
  const title = state.title.trim();
  if (!title) errors.title = "Заглавието е задължително";
  else if (title.length > SCHEDULE_LIMITS.title)
    errors.title = `Най-много ${SCHEDULE_LIMITS.title} знака`;
  if (state.description.length > SCHEDULE_LIMITS.description)
    errors.description = `Най-много ${SCHEDULE_LIMITS.description} знака`;
  if (state.notes.length > SCHEDULE_LIMITS.notes)
    errors.notes = `Най-много ${SCHEDULE_LIMITS.notes} знака`;
  const links = linkLines(state.links);
  if (links.length > SCHEDULE_LIMITS.links)
    errors.links = `Най-много ${SCHEDULE_LIMITS.links} връзки`;
  else if (links.some((link) => link.length > 2000 || !isHttpUrl(link)))
    errors.links = "Всяка връзка трябва да е http или https адрес";
  return errors;
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p className="text-sm text-destructive" role="alert">
      {message}
    </p>
  ) : null;
}

/** Create or edit one Schedule entry (a right-hand sheet; full width on a phone). */
export function EntryFormSheet({
  open,
  onOpenChange,
  eventId,
  schedule,
  entry,
  defaultDate,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  schedule: ScheduleView;
  /** Null/undefined: create. */
  entry?: ScheduleEntryView | null;
  defaultDate: string;
  /** Called with the saved entry's date, e.g. to show that day. */
  onSaved?: (date: string) => void;
}) {
  const save = useSaveEntry(eventId);
  const withdraw = useWithdrawEntry(eventId);
  const restore = useRestoreEntry(eventId);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showOwners, setShowOwners] = useState(false);
  // Saving the Owners moves the entry's version; the form then saves against
  // the new one instead of failing as a conflict with its own change.
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(entry?.updatedAt);
  const entriesById = useMemo(
    () => new Map(schedule.days.flatMap((d) => d.entries).map((e) => [e.id, e])),
    [schedule.days],
  );
  // `entry` is the snapshot the form opened with; Owners come from the live one.
  const liveEntry = entry ? (entriesById.get(entry.id) ?? entry) : null;
  const [state, setState] = useState<FormState>(() => toState(entry, defaultDate));
  const [errors, setErrors] = useState<Errors>({});
  const [serverMessages, setServerMessages] = useState<string[]>([]);
  const editing = Boolean(entry);

  useEffect(() => {
    if (!open) return;
    setState(toState(entry, defaultDate));
    setErrors({});
    setServerMessages([]);
    setShowHistory(false);
    setShowOwners(false);
    setExpectedUpdatedAt(entry?.updatedAt);
  }, [open, entry, defaultDate]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setState((prev) => ({ ...prev, [key]: value }));

  function toggleAudience(audience: ScheduleAudience, checked: boolean) {
    set(
      "audiences",
      checked
        ? [...state.audiences, audience]
        : state.audiences.filter((a) => a !== audience),
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = validate(state, schedule.period, entry?.date);
    setErrors(found);
    setServerMessages([]);
    if (Object.keys(found).length > 0) return;

    const input: ScheduleEntryInput = {
      date: state.date,
      startTime: state.startTime || null,
      endTime: state.endTime || null,
      title: state.title.trim(),
      locationId: state.locationId === NO_LOCATION ? null : state.locationId,
      audiences: state.audiences,
      description: state.description,
      notes: state.notes,
      links: linkLines(state.links),
    };
    save.mutate(
      entry
        ? {
            entryId: entry.id,
            expectedUpdatedAt: expectedUpdatedAt ?? entry.updatedAt,
            input,
          }
        : { input },
      {
        onSuccess: () => {
          toast.success(editing ? "Записът е запазен" : "Записът е добавен");
          onOpenChange(false);
          onSaved?.(input.date);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) {
            setServerMessages([error.message || ENTRY_CONFLICT_MESSAGE]);
            return;
          }
          const issues = issueMessages(error);
          setServerMessages(
            issues.length > 0
              ? issues
              : [
                  error instanceof ApiError
                    ? error.message
                    : "Записът не бе запазен. Опитайте отново.",
                ],
          );
        },
      },
    );
  }

  const outOfPeriod =
    editing &&
    schedule.period &&
    entry &&
    (entry.date < schedule.period.from || entry.date > schedule.period.to);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{editing ? "Редакция на запис" : "Нов запис"}</SheetTitle>
          <SheetDescription>
            Промените са видими веднага за всички, които могат да виждат записа.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={submit} className="flex flex-1 flex-col gap-4 px-4" noValidate>
          {serverMessages.length > 0 ? (
            <div
              className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
              role="alert"
            >
              {serverMessages.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor="entry-title">Заглавие</Label>
            <Input
              id="entry-title"
              value={state.title}
              maxLength={SCHEDULE_LIMITS.title}
              onChange={(e) => set("title", e.target.value)}
              aria-invalid={Boolean(errors.title)}
              className="h-11 sm:h-9"
            />
            <FieldError message={errors.title} />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="entry-date">Дата</Label>
            <Input
              id="entry-date"
              type="date"
              value={state.date}
              min={schedule.period?.from}
              max={schedule.period?.to}
              onChange={(e) => set("date", e.target.value)}
              aria-invalid={Boolean(errors.date)}
              className="h-11 sm:h-9"
            />
            {outOfPeriod ? (
              <p className="text-sm text-muted-foreground">
                Датата е извън периода на програмата (датите на събитието са
                променени).
              </p>
            ) : null}
            <FieldError message={errors.date} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="entry-start">Начало</Label>
              <Input
                id="entry-start"
                type="time"
                value={state.startTime}
                onChange={(e) => set("startTime", e.target.value)}
                aria-invalid={Boolean(errors.startTime)}
                className="h-11 sm:h-9"
              />
              <FieldError message={errors.startTime} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="entry-end">Край</Label>
              <Input
                id="entry-end"
                type="time"
                value={state.endTime}
                onChange={(e) => set("endTime", e.target.value)}
                aria-invalid={Boolean(errors.endTime)}
                className="h-11 sm:h-9"
              />
              <FieldError message={errors.endTime} />
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            Часовете не са задължителни; запис без час е в началото на деня.
          </p>

          <div className="grid gap-1.5">
            <Label htmlFor="entry-location">Място</Label>
            <Select
              value={state.locationId}
              onValueChange={(value) => set("locationId", value)}
            >
              <SelectTrigger id="entry-location" className="h-11 w-full sm:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_LOCATION}>Без място</SelectItem>
                {schedule.locations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {schedule.locations.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Местата се добавят от страница „Места“.
              </p>
            ) : null}
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">За кого е</legend>
            <div className="grid grid-cols-2 gap-1">
              {SCHEDULE_AUDIENCES.map((audience) => (
                <label
                  key={audience}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-1 text-sm"
                >
                  <Checkbox
                    checked={state.audiences.includes(audience)}
                    onCheckedChange={(checked) =>
                      toggleAudience(audience, checked === true)
                    }
                  />
                  {SCHEDULE_AUDIENCE_LABELS[audience]}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Без избрана група записът е за всички.
            </p>
          </fieldset>

          <div className="grid gap-1.5">
            <Label htmlFor="entry-description">Описание</Label>
            <Textarea
              id="entry-description"
              value={state.description}
              onChange={(e) => set("description", e.target.value)}
              aria-invalid={Boolean(errors.description)}
            />
            <FieldError message={errors.description} />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="entry-links">Връзки</Label>
            <Textarea
              id="entry-links"
              value={state.links}
              placeholder="https://…"
              onChange={(e) => set("links", e.target.value)}
              aria-invalid={Boolean(errors.links)}
            />
            <p className="text-xs text-muted-foreground">
              По една на ред, до {SCHEDULE_LIMITS.links}, само http или https.
            </p>
            <FieldError message={errors.links} />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="entry-notes">Бележки за екипа</Label>
            <Textarea
              id="entry-notes"
              value={state.notes}
              onChange={(e) => set("notes", e.target.value)}
              aria-invalid={Boolean(errors.notes)}
            />
            <p className="text-xs text-muted-foreground">
              Виждат се само от екипа, не и в Портала.
            </p>
            <FieldError message={errors.notes} />
          </div>

          {liveEntry && !liveEntry.withdrawnAt ? (
            <div className="grid gap-1.5">
              <Label>Отговорници</Label>
              {liveEntry.owners && liveEntry.owners.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-muted-foreground">
                  {liveEntry.owners.map((owner) => (
                    <li
                      key={owner.subject}
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-1 break-words"
                    >
                      <OwnerBadge name={ownerName(owner)} />
                      {owner.task ? <span>{owner.task}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Още няма отговорници.</p>
              )}
              <Button
                type="button"
                variant="outline"
                className="h-11 w-fit sm:h-9"
                onClick={() => setShowOwners(true)}
              >
                <Users /> Добави или промени отговорници
              </Button>
            </div>
          ) : null}

          {entry ? <LastChange entry={entry} relative className="mt-auto" /> : null}
          <SheetFooter
            className={cn(
              "-mx-4 flex-row flex-wrap justify-end gap-2 border-t bg-background",
              entry && "-mt-2",
            )}
          >
            {entry ? (
              <Button
                type="button"
                variant="ghost"
                className="h-11 sm:h-9"
                onClick={() => setShowHistory(true)}
              >
                <History /> История
              </Button>
            ) : null}
            {entry && !entry.withdrawnAt ? (
              <Button
                type="button"
                variant="outline"
                className="mr-auto h-11 text-destructive hover:text-destructive sm:h-9"
                onClick={() => setConfirmWithdraw(true)}
              >
                <Ban /> Отмени записа
              </Button>
            ) : null}
            {entry?.withdrawnAt ? (
              <Button
                type="button"
                variant="outline"
                className="mr-auto h-11 sm:h-9"
                disabled={restore.isPending}
                onClick={() =>
                  restore.mutate(
                    { entryId: entry.id, expectedUpdatedAt: entry.updatedAt },
                    {
                      onSuccess: () => {
                        toast.success("Записът е върнат");
                        onOpenChange(false);
                      },
                    },
                  )
                }
              >
                <RotateCcw /> Върни
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => onOpenChange(false)}
            >
              Отказ
            </Button>
            <Button type="submit" disabled={save.isPending} className="h-11 sm:h-9">
              {save.isPending ? "Запазване…" : editing ? "Запази" : "Добави"}
            </Button>
          </SheetFooter>
        </form>
        <EntryHistorySheet
          eventId={eventId}
          entry={showHistory && entry ? entry : null}
          onOpenChange={setShowHistory}
        />
        <OwnersSheet
          open={showOwners && liveEntry !== null}
          onOpenChange={setShowOwners}
          eventId={eventId}
          entry={liveEntry}
          entriesById={entriesById}
          onSaved={(saved) => setExpectedUpdatedAt(saved.updatedAt)}
        />
        {entry ? (
          <ConfirmDialog
            open={confirmWithdraw}
            onOpenChange={setConfirmWithdraw}
            title="Да се отмени ли записът?"
            description="Записът остава в програмата зачертан като „отпада“, докато мине датата му. Може да се върне."
            confirmLabel="Отмени записа"
            loading={withdraw.isPending}
            onConfirm={() =>
              withdraw.mutate(
                { entryId: entry.id, expectedUpdatedAt: entry.updatedAt },
                {
                  onSuccess: () => {
                    toast.success("Записът отпада");
                    onOpenChange(false);
                  },
                  onSettled: () => setConfirmWithdraw(false),
                },
              )
            }
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
