import { Check, Mail, Phone, Search, Star } from "lucide-react";
import type { RegistrationStatus } from "@/core/entities";
import {
  REGISTRATION_STATUS_LABELS,
  REGISTRATION_STATUSES,
} from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { registrationStatusBadgeVariant } from "@/ui/components/registration/statusBadge";
import { cn } from "@/lib/utils";

export interface AdminParticipant {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  role: string;
  status: RegistrationStatus;
  attended: boolean;
  scorable: boolean;
}

/**
 * Master-detail participants workspace: a compact roster on the left, a full
 * detail panel for the selected participant on the right (status, attendance,
 * scoring and contact in one place) — replacing scattered inline cells.
 */
export function AdminParticipantsView({
  participants,
  selectedId,
  onSelect,
  query,
  onQueryChange,
  loading,
  showScore,
  onStatusChange,
  onToggleAttended,
  onScore,
}: {
  participants: AdminParticipant[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  query: string;
  onQueryChange: (q: string) => void;
  loading?: boolean;
  showScore?: boolean;
  onStatusChange?: (id: string, status: RegistrationStatus) => void;
  onToggleAttended?: (id: string, attended: boolean) => void;
  onScore?: (id: string) => void;
}) {
  const selected = participants.find((p) => p.id === selectedId) ?? null;

  return (
    <div>
      <PageHeader
        eyebrow="Event"
        title="Participants"
        description="Review registrations and update status, attendance or scoring."
      />

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* Roster */}
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by name, ID, phone…"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
              />
            </div>
          </div>
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Loading…</p>
          ) : participants.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No registrations for this event yet.
            </p>
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {participants.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(p.id)}
                    className={cn(
                      "flex w-full items-center gap-3 border-b px-4 py-3 text-left transition-colors last:border-b-0",
                      p.id === selectedId ? "bg-accent" : "hover:bg-accent/50",
                    )}
                  >
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        p.status === "confirmed" && "bg-[var(--success)]",
                        p.status === "waitlisted" && "bg-[var(--warning)]",
                        p.status === "cancelled" && "bg-[var(--destructive)]",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{p.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {p.category} · {p.role}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">
                      {p.code}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Detail panel */}
        <aside className="rounded-xl border bg-card p-6">
          {!selected ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              Select a participant to see details.
            </p>
          ) : (
            <div className="space-y-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-xl font-extrabold leading-tight">
                    {selected.name}
                  </h3>
                  <Badge variant={registrationStatusBadgeVariant(selected.status)}>
                    {REGISTRATION_STATUS_LABELS[selected.status]}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-sm text-muted-foreground">
                  {selected.code}
                </p>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="size-4" /> {selected.email}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="size-4" /> {selected.phone}
                </div>
              </div>

              <dl className="divide-y border-y">
                <Row label="Category" value={selected.category} />
                <Row label="Role" value={selected.role} />
              </dl>

              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                  Actions
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant={selected.attended ? "default" : "outline"}
                    size="sm"
                    onClick={() =>
                      onToggleAttended?.(selected.id, !selected.attended)
                    }
                  >
                    <Check /> {selected.attended ? "Checked in" : "Check in"}
                  </Button>
                  {showScore && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!selected.scorable}
                      onClick={() => onScore?.(selected.id)}
                    >
                      <Star /> Score
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {REGISTRATION_STATUSES.map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={selected.status === s ? "secondary" : "ghost"}
                      onClick={() => onStatusChange?.(selected.id, s)}
                    >
                      {REGISTRATION_STATUS_LABELS[s]}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
