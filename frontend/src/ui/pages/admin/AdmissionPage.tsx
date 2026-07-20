import { useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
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
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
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

function displayName(p: EventParticipant): string {
  return (
    p.participant?.name ??
    p.participant?.username ??
    p.registration.logtoSubject
  );
}

export function AdmissionPage() {
  const { eventId, event } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const update = useAdminUpdateRegistration(eventId);
  const [query, setQuery] = useState("");

  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Update failed");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = participants.data ?? [];
    if (!q) return rows;
    return rows.filter((p) => {
      const haystack = [
        p.registration.code,
        displayName(p),
        p.participant?.phone ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [participants.data, query]);

  return (
    <div>
      <PageHeader
        eyebrow="Event"
        title="Admission"
        description="On-site check-in: find a participant, toggle their status, and print a badge."
      />

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, ID or phone…"
          className="h-11 pl-9 text-base"
        />
      </div>

      {participants.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {query ? "No matching participants." : "No registrations yet."}
        </p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((p) => {
            const r = p.registration;
            return (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3"
              >
                <span className="w-16 font-mono text-lg font-semibold tabular-nums">
                  {r.code}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{displayName(p)}</div>
                  <div className="text-xs text-muted-foreground">
                    {PARTICIPATION_ROLE_LABELS[r.participationRole]}
                    {p.participant?.phone ? ` · ${p.participant.phone}` : ""}
                  </div>
                </div>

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
                  <SelectTrigger size="sm" className="w-36">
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

                <label className="flex items-center gap-2 text-sm font-medium">
                  <Checkbox
                    checked={r.attended}
                    onCheckedChange={(checked) =>
                      update.mutate(
                        { id: r.id, input: { attended: checked === true } },
                        { onError },
                      )
                    }
                  />
                  Checked in
                </label>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    printBadge({
                      code: r.code,
                      name: displayName(p),
                      role: PARTICIPATION_ROLE_LABELS[r.participationRole],
                      eventName: event?.name ?? "",
                    })
                  }
                >
                  <Printer className="h-4 w-4" /> Badge
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
