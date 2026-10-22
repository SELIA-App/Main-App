import { useMemo, useRef, useState } from "react";
import { Check, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminSetRegistrationStatus,
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import {
  PARTICIPATION_ROLE_LABELS,
  ACTIVE_REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LABELS,
  isCancelledRegistrationStatus,
  type EventParticipant,
} from "@/core/entities";
import type {
  AdminRegistrationUpdate,
  RegistrationStatusUpdate,
} from "@/core/ports";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { registrationStatusBadgeVariant } from "@/ui/components/registration/statusBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { printBadge } from "@/ui/lib/printBadge";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { cn } from "@/lib/utils";

function displayName(p: EventParticipant): string {
  return (
    p.participant?.name ?? p.participant?.username ?? p.registration.logtoSubject
  );
}

export function AdmissionPage() {
  const { eventId, event } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const update = useAdminUpdateRegistration(eventId);
  const setStatus = useAdminSetRegistrationStatus(eventId);
  const [query, setQuery] = useState("");
  const pendingRegistrationIds = useRef(new Set<string>());
  const [pendingRows, setPendingRows] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Неуспешна промяна");

  function updateRegistration(
    id: string,
    input: AdminRegistrationUpdate,
  ) {
    runRowWrite(id, (options) => update.mutate({ id, input }, options));
  }

  function setRegistrationStatus(id: string, status: RegistrationStatusUpdate) {
    runRowWrite(id, (options) => setStatus.mutate({ id, status }, options));
  }

  function runRowWrite(
    id: string,
    write: (options: {
      onError: (e: unknown) => void;
      onSettled: () => void;
    }) => void,
  ) {
    // The mutation is shared by all rows. Track the affected row separately so
    // a rapid second click cannot enqueue another write for the same record.
    if (pendingRegistrationIds.current.has(id)) return;
    pendingRegistrationIds.current.add(id);
    setPendingRows((rows) => new Set(rows).add(id));
    write({
      onError,
      onSettled: () => {
        pendingRegistrationIds.current.delete(id);
        setPendingRows((rows) => {
          const next = new Set(rows);
          next.delete(id);
          return next;
        });
      },
    });
  }

  const rows = participants.data ?? [];
  const checkedIn = rows.filter((p) => p.registration.attended).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((p) =>
      [p.registration.code, displayName(p), p.participant?.phone ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [rows, query]);

  return (
    <div>
      <PageHeader
        eyebrow="Състезание"
        title="Регистратура"
        description="Регистратура в деня на събитието: намерете участник, отбележете присъствие и отпечатайте бадж."
        actions={
          <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
            {checkedIn} / {rows.length} присъстващи
          </span>
        }
      />

      {/* Prominent check-in search */}
      <div className="relative mb-5">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Търсене по име, идентификатор или телефон…"
          className="h-14 rounded-xl pl-12 text-lg"
        />
      </div>

      {participants.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {query ? "Няма намерени участници." : "Все още няма регистрации."}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((p) => {
            const r = p.registration;
            const pending = pendingRows.has(r.id);
            return (
              <li
                key={r.id}
                className={cn(
                  "flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4 transition-colors",
                  r.attended && "border-[var(--success)]/40",
                )}
              >
                <span className="w-16 shrink-0 font-mono text-xl font-black tabular-nums">
                  {r.code}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-lg font-bold">
                    {displayName(p)}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {PARTICIPATION_ROLE_LABELS[r.participationRole]}
                    {p.participant?.phone ? ` · ${p.participant.phone}` : ""}
                  </div>
                </div>

                <Badge variant={registrationStatusBadgeVariant(r.status)}>
                  {REGISTRATION_STATUS_LABELS[r.status]}
                </Badge>

                {isCancelledRegistrationStatus(r.status) ? (
                  <span className="text-sm text-muted-foreground">
                    Отказана
                  </span>
                ) : (
                  <Select
                    value={r.status}
                    disabled={pending}
                    onValueChange={(v) =>
                      setRegistrationStatus(r.id, v as RegistrationStatusUpdate)
                    }
                  >
                    <SelectTrigger size="sm" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACTIVE_REGISTRATION_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {REGISTRATION_STATUS_LABELS[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {/* Prominent one-tap check-in toggle */}
                <Button
                  variant={r.attended ? "default" : "outline"}
                  disabled={pending || isCancelledRegistrationStatus(r.status)}
                  onClick={() => updateRegistration(r.id, { attended: !r.attended })}
                >
                  <Check /> {pending ? "Запазване…" : r.attended ? "Присъства" : "Маркирай присъствие"}
                </Button>

                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Отпечатай бадж"
                  onClick={() =>
                    printBadge({
                      code: r.code,
                      name: displayName(p),
                      role: PARTICIPATION_ROLE_LABELS[r.participationRole],
                      eventName: event?.name ?? "",
                    })
                  }
                >
                  <Printer className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
