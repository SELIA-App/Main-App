import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useEventTeam } from "@/application/team";
import {
  SCHEDULE_LIMITS,
  teamMemberName,
  type ScheduleEntryView,
  type ScheduleOwnerInput,
  type ScheduleOwnerView,
} from "@/core/entities";
import { bookedAt } from "@/lib/scheduleTeam";
import { cn } from "@/lib/utils";
import { OverlapMark } from "@/ui/components/schedule/OverlapWarning";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import { Textarea } from "@/ui/components/ui/textarea";

export const UNKNOWN_OWNER = "Непознат потребител";
const NO_ACCESS = "няма достъп до Програмата";
/** With more members than this, the list gets a search field. */
const SEARCH_FROM = 10;

interface Row {
  subject: string;
  name: string;
  /** Why the row is marked, if at all. */
  mark: string | null;
  keywords: string;
}

/**
 * The entry's Owners, chosen from the event's team inside the entry form and
 * saved with it. Picking a member opens the field for their Task; picking them
 * again takes them off. An Owner who has left the team stays on top, marked,
 * and can only be taken off. A yellow triangle marks whoever is already on
 * another entry at this time.
 */
export function OwnerPicker({
  eventId,
  value,
  onChange,
  current,
  dayEntries,
  slot,
}: {
  eventId: string;
  value: ScheduleOwnerInput[];
  onChange: (owners: ScheduleOwnerInput[]) => void;
  /** The entry's saved Owners, for the names of those off the team. */
  current: ScheduleOwnerView[];
  /** The entries on the form's date. */
  dayEntries: ScheduleEntryView[];
  slot: { startTime: string | null; endTime: string | null; exceptId?: string };
}) {
  const team = useEventTeam(eventId);
  const [query, setQuery] = useState("");

  const rows = useMemo<Row[]>(() => {
    const members = team.data ?? [];
    const inTeam = new Set(members.map((m) => m.subject));
    const offTeam = value
      .filter((owner) => team.data && !inTeam.has(owner.subject))
      .map((owner) => ({
        subject: owner.subject,
        name:
          current.find((o) => o.subject === owner.subject)?.name ?? UNKNOWN_OWNER,
        mark: "не е в екипа",
        keywords: "",
      }));
    return [
      ...offTeam,
      ...members.map((member) => ({
        subject: member.subject,
        name: teamMemberName(member),
        mark: member.staff ? null : NO_ACCESS,
        keywords: [member.name, member.email, member.username, member.phone]
          .filter(Boolean)
          .join(" ")
          .toLowerCase(),
      })),
    ];
  }, [team.data, value, current]);

  const picked = new Map(value.map((owner) => [owner.subject, owner]));
  const q = query.trim().toLowerCase();
  const shown = q
    ? rows.filter((row) => picked.has(row.subject) || row.keywords.includes(q))
    : rows;
  const full = value.length >= SCHEDULE_LIMITS.owners;

  const toggle = (subject: string) =>
    onChange(
      picked.has(subject)
        ? value.filter((owner) => owner.subject !== subject)
        : full
          ? value
          : [...value, { subject, task: "" }],
    );
  const setTask = (subject: string, task: string) =>
    onChange(value.map((owner) => (owner.subject === subject ? { ...owner, task } : owner)));

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Отговорници</legend>
      <p className="text-xs text-muted-foreground">
        Натиснете член на екипа, за да го изберете, и напишете задачата му.
        Повторно натискане го маха.
      </p>

      {(team.data?.length ?? 0) > SEARCH_FROM ? (
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Търсене по име или имейл…"
          aria-label="Търсене в екипа"
          className="h-11 sm:h-9"
        />
      ) : null}

      {team.isLoading ? (
        <p className="text-sm text-muted-foreground">Зареждане…</p>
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
        <ul className="space-y-1.5">
          {shown.map((row) => {
            const owner = picked.get(row.subject);
            const busy = bookedAt(row.subject, dayEntries, slot);
            const tooLong = (owner?.task.length ?? 0) > SCHEDULE_LIMITS.task;
            return (
              <li
                key={row.subject}
                className={cn("rounded-lg border", owner && "border-primary bg-primary/5")}
              >
                <div className="flex items-center gap-2 pr-3">
                  <button
                    type="button"
                    aria-pressed={Boolean(owner)}
                    disabled={!owner && full}
                    onClick={() => toggle(row.subject)}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-sm border",
                        owner && "border-primary bg-primary text-primary-foreground",
                      )}
                      aria-hidden
                    >
                      {owner ? <Check className="size-3" /> : null}
                    </span>
                    <span className="min-w-0 break-words font-medium">
                      {row.name}
                      {row.mark ? (
                        <span className="ml-2 text-xs font-normal text-warning">{row.mark}</span>
                      ) : null}
                    </span>
                  </button>
                  <OverlapMark overlaps={busy} />
                </div>
                {owner ? (
                  <div className="space-y-1 px-3 pb-3">
                    <Label htmlFor={`task-${row.subject}`} className="sr-only">
                      Задача на {row.name}
                    </Label>
                    <Textarea
                      id={`task-${row.subject}`}
                      value={owner.task}
                      placeholder="Задача, напр. „посреща гостите“"
                      aria-invalid={tooLong}
                      onChange={(e) => setTask(row.subject, e.target.value)}
                    />
                    <p
                      className={cn(
                        "text-xs",
                        tooLong ? "text-destructive" : "text-muted-foreground",
                      )}
                    >
                      {owner.task.length}/{SCHEDULE_LIMITS.task}
                    </p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {full ? (
        <p className="text-xs text-muted-foreground">
          Най-много {SCHEDULE_LIMITS.owners} отговорници.
        </p>
      ) : null}
    </fieldset>
  );
}
