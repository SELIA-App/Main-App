import { useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  ENTRY_CONFLICT_MESSAGE,
  issueMessages,
  useSetOwners,
} from "@/application/schedule";
import { useEventTeam } from "@/application/team";
import {
  SCHEDULE_LIMITS,
  type ScheduleEntryView,
  type ScheduleOwnerInput,
} from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { overlapRefs } from "@/lib/scheduleFormat";
import { OverlapWarning } from "@/ui/components/schedule/OverlapWarning";
import { Button } from "@/ui/components/ui/button";
import { Combobox } from "@/ui/components/ui/combobox";
import { Label } from "@/ui/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { Textarea } from "@/ui/components/ui/textarea";

export const UNKNOWN_OWNER = "Непознат потребител";
const NO_ACCESS = "няма достъп до Програмата";

/**
 * Pick the Team members who own an entry, each with a Task (`PUT …/owners`).
 * A member without access to the Schedule may be picked, but is marked.
 */
export function OwnersSheet({
  open,
  onOpenChange,
  eventId,
  entry,
  entriesById,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  entry: ScheduleEntryView | null;
  /** To name the entries an Owner overlaps with. */
  entriesById: Map<string, ScheduleEntryView>;
  /** Called with the saved entry, e.g. so an open edit form keeps its version. */
  onSaved?: (entry: ScheduleEntryView) => void;
}) {
  const staff = useEventTeam(eventId, open);
  const save = useSetOwners(eventId);
  const [owners, setOwners] = useState<ScheduleOwnerInput[]>([]);
  const [messages, setMessages] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setOwners((entry?.owners ?? []).map((o) => ({ subject: o.subject, task: o.task })));
    setMessages([]);
    // Reset on open only; a refetch must not wipe what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry?.id]);

  const staffBySubject = useMemo(
    () => new Map((staff.data ?? []).map((s) => [s.subject, s])),
    [staff.data],
  );
  const options = useMemo(
    () =>
      (staff.data ?? [])
        .filter((s) => !owners.some((o) => o.subject === s.subject))
        .map((s) => ({
          value: s.subject,
          label: s.name ?? s.email ?? s.username ?? UNKNOWN_OWNER,
          badge: !s.staff
            ? NO_ACCESS
            : s.name
              ? (s.email ?? undefined)
              : undefined,
          keywords: [s.email, s.username].filter((v): v is string => Boolean(v)),
        })),
    [staff.data, owners],
  );

  const nameOf = (subject: string) => {
    const s = staffBySubject.get(subject);
    return (
      s?.name ??
      s?.email ??
      s?.username ??
      entry?.owners?.find((o) => o.subject === subject)?.name ??
      UNKNOWN_OWNER
    );
  };

  /** Why an Owner is marked: not on the team, or no access to the Schedule. */
  const markOf = (subject: string): string | null => {
    if (!staff.data) return null;
    const member = staffBySubject.get(subject);
    if (!member) return "не е в екипа";
    return member.staff ? null : NO_ACCESS;
  };

  const tooLong = owners.some((o) => o.task.length > SCHEDULE_LIMITS.task);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!entry || tooLong) return;
    setMessages([]);
    save.mutate(
      {
        entryId: entry.id,
        expectedUpdatedAt: entry.updatedAt,
        owners: owners.map((o) => ({ subject: o.subject, task: o.task.trim() })),
      },
      {
        onSuccess: (saved) => {
          onSaved?.(saved);
          toast.success("Отговорниците са запазени");
          onOpenChange(false);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) {
            setMessages([error.message || ENTRY_CONFLICT_MESSAGE]);
            return;
          }
          const issues = issueMessages(error);
          setMessages(
            issues.length > 0
              ? issues
              : [
                  error instanceof ApiError
                    ? error.message
                    : "Отговорниците не бяха запазени. Опитайте отново.",
                ],
          );
        },
      },
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Отговорници</SheetTitle>
          <SheetDescription className="break-words">
            {entry?.title}. Отговорник може да е само член на екипа.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={submit} className="flex flex-1 flex-col gap-4 px-4" noValidate>
          {messages.length > 0 ? (
            <div
              className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
              role="alert"
            >
              {messages.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor="owner-add">Добави отговорник</Label>
            <Combobox
              id="owner-add"
              // Remount after each pick so the picker is empty again.
              key={owners.length}
              options={options}
              onChange={(subject) =>
                setOwners((prev) =>
                  prev.length >= SCHEDULE_LIMITS.owners
                    ? prev
                    : [...prev, { subject, task: "" }],
                )
              }
              placeholder={staff.isLoading ? "Зареждане…" : "Търсене по име или имейл"}
              searchPlaceholder="Име или имейл…"
              emptyText={
                staff.data?.length === 0
                  ? "В екипа още няма никого. Добавя се от „Събития“ → „Екип“."
                  : "Няма такъв член на екипа."
              }
              disabled={staff.isLoading || owners.length >= SCHEDULE_LIMITS.owners}
              className="h-11 sm:h-9"
            />
            {staff.isError ? (
              <p className="text-sm text-destructive" role="alert">
                Екипът не може да се зареди.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => void staff.refetch()}
                >
                  Опитай отново
                </button>
              </p>
            ) : null}
          </div>

          {owners.length === 0 ? (
            <p className="text-sm text-muted-foreground">Още няма отговорници.</p>
          ) : (
            <ul className="space-y-3">
              {owners.map((owner, index) => (
                <li key={owner.subject} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-medium">
                      {nameOf(owner.subject)}
                      {markOf(owner.subject) ? (
                        <span className="ml-2 text-xs font-normal text-warning">
                          {markOf(owner.subject)}
                        </span>
                      ) : null}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0 sm:size-9"
                      aria-label={`Махни ${nameOf(owner.subject)}`}
                      onClick={() =>
                        setOwners((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <OverlapWarning
                    overlaps={overlapRefs(
                      entry?.owners?.find((o) => o.subject === owner.subject)
                        ?.overlapsWith ?? [],
                      entriesById,
                    )}
                  />
                  <Label htmlFor={`task-${index}`} className="sr-only">
                    Задача на {nameOf(owner.subject)}
                  </Label>
                  <Textarea
                    id={`task-${index}`}
                    value={owner.task}
                    placeholder="Задача, напр. „посреща гостите“"
                    aria-invalid={owner.task.length > SCHEDULE_LIMITS.task}
                    onChange={(e) =>
                      setOwners((prev) =>
                        prev.map((o, i) =>
                          i === index ? { ...o, task: e.target.value } : o,
                        ),
                      )
                    }
                  />
                  <p
                    className={
                      owner.task.length > SCHEDULE_LIMITS.task
                        ? "text-xs text-destructive"
                        : "text-xs text-muted-foreground"
                    }
                  >
                    {owner.task.length}/{SCHEDULE_LIMITS.task}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <SheetFooter className="-mx-4 mt-auto flex-row justify-end gap-2 border-t bg-background">
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => onOpenChange(false)}
            >
              Отказ
            </Button>
            <Button
              type="submit"
              disabled={save.isPending || tooLong}
              className="h-11 sm:h-9"
            >
              {save.isPending ? "Запазване…" : "Запази"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
