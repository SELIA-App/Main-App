import { useMemo, useState } from "react";
import { Check, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import {
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUS_LABELS,
  REGISTRATION_STATUSES,
  type EventParticipant,
} from "@/core/entities";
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
  const [query, setQuery] = useState("");

  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Update failed");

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
        eyebrow="Event"
        title="Admission"
        description="On-site check-in: find a participant, mark attendance and print a badge."
        actions={
          <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
            {checkedIn} / {rows.length} checked in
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
          placeholder="Search by name, ID or phone…"
          className="h-14 rounded-xl pl-12 text-lg"
        />
      </div>

      {participants.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {query ? "No matching participants." : "No registrations yet."}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((p) => {
            const r = p.registration;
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

                <Select
                  value={r.status}
                  onValueChange={(v) =>
                    update.mutate(
                      {
                        id: r.id,
                        input: {
                          status: v as (typeof REGISTRATION_STATUSES)[number],
                        },
                      },
                      { onError },
                    )
                  }
                >
                  <SelectTrigger size="sm" className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REGISTRATION_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {REGISTRATION_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Prominent one-tap check-in toggle */}
                <Button
                  variant={r.attended ? "default" : "outline"}
                  onClick={() =>
                    update.mutate(
                      { id: r.id, input: { attended: !r.attended } },
                      { onError },
                    )
                  }
                >
                  <Check /> {r.attended ? "Checked in" : "Check in"}
                </Button>

                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Print badge"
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
