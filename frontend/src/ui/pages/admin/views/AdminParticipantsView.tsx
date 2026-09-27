import { ArrowRight, Check, FileSpreadsheet, Lock, Mail, Phone, Search, Star, X } from "lucide-react";
import type { RegistrationStatus } from "@/core/entities";
import {
  ACTIVE_REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LABELS,
  REGISTRATION_STATUSES,
  isCancelledRegistrationStatus,
} from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/ui/components/ui/tooltip";
import { registrationStatusBadgeVariant } from "@/ui/components/registration/statusBadge";
import { cn } from "@/lib/utils";

/**
 * Whether the current juror/admin may score this participant:
 *  - "assignable"  → they have a jury assignment covering the category
 *  - "unassigned"  → scorable, but the viewer isn't an assigned juror for it
 *  - "no-category" → nothing to score (registration has no category)
 */
export type ScoreState = "assignable" | "unassigned" | "no-category";

/**
 * The colour of the dot in front of every roster row. It encodes registration
 * status and nothing else — the legend above the list spells that out, since a
 * bare coloured dot is not self-explanatory.
 */
const STATUS_DOT: Record<RegistrationStatus, string> = {
  confirmed: "bg-[var(--success)]",
  waitlisted: "bg-yellow-400 dark:bg-yellow-300 ring-1 ring-yellow-500/50",
  cancelled_by_participant: "border border-[var(--destructive)] bg-transparent",
  cancelled_by_admin: "bg-[var(--destructive)]",
};

export interface AdminParticipant {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  role: string;
  teacherSubject: string | null;
  status: RegistrationStatus;
  attended: boolean;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancelledBySubject: string | null;
  cancellationActorName: string | null;
  scoreState: ScoreState;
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
  filterLabel,
  onClearFilter,
  onStatusChange,
  onToggleAttended,
  updating = false,
  onScore,
  onOpenJury,
  onExport,
}: {
  participants: AdminParticipant[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  query: string;
  onQueryChange: (q: string) => void;
  loading?: boolean;
  showScore?: boolean;
  filterLabel?: string;
  onClearFilter?: () => void;
  onStatusChange?: (id: string, status: RegistrationStatus) => void;
  onToggleAttended?: (id: string, attended: boolean) => void;
  /** Prevents a second status/attendance write for the selected participant. */
  updating?: boolean;
  onScore?: (id: string) => void;
  onOpenJury?: () => void;
  onExport?: () => void;
}) {
  const selected = participants.find((p) => p.id === selectedId) ?? null;

  return (
    <div>
      <PageHeader
        eyebrow="Event"
        title="Participants"
        description="Review registrations and update status, attendance or scoring."
        actions={
          onExport ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExport}
              className="gap-1.5 font-medium"
            >
              <FileSpreadsheet className="size-4 text-emerald-600" />
              Експорт в Excel
            </Button>
          ) : undefined
        }
      />


      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* Roster */}
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="space-y-2 border-b p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by name, ID, phone…"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="font-semibold">Status:</span>
              {REGISTRATION_STATUSES.map((st) => (
                <span key={st} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-full", STATUS_DOT[st])} />
                  {REGISTRATION_STATUS_LABELS[st]}
                </span>
              ))}
            </div>
            {filterLabel ? (
              <button
                type="button"
                onClick={onClearFilter}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-accent/70"
              >
                {filterLabel}
                <X className="size-3" />
              </button>
            ) : null}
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
                      title={`Status: ${REGISTRATION_STATUS_LABELS[p.status]}`}
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        STATUS_DOT[p.status],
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
                  <Badge
                    variant={registrationStatusBadgeVariant(selected.status)}
                  >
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
                {selected.teacherSubject !== null && (
                  <Row
                    label="Teacher subject"
                    value={selected.teacherSubject}
                  />
                )}
              </dl>

              {isCancelledRegistrationStatus(selected.status) && (
                <section
                  className={cn(
                    "space-y-2 rounded-lg border p-4",
                    selected.status === "cancelled_by_participant"
                      ? "border-dashed border-destructive/40 bg-destructive/5"
                      : "border-destructive/30 bg-destructive/10",
                  )}
                >
                  <h4 className="text-sm font-bold">Cancellation details</h4>
                  <dl className="space-y-2 text-sm">
                    <Row
                      label="Cancelled by"
                      value={
                        selected.status === "cancelled_by_participant"
                          ? "Participant"
                          : "Administrator"
                      }
                    />
                    {selected.cancelledAt && (
                      <Row
                        label="Date"
                        value={new Date(selected.cancelledAt).toLocaleString()}
                      />
                    )}
                    {selected.cancellationReason && (
                      <Row label="Reason" value={selected.cancellationReason} />
                    )}
                    {selected.status === "cancelled_by_admin" && (
                      <Row
                        label="Administrator"
                        value={
                          selected.cancellationActorName ??
                          selected.cancelledBySubject ??
                          "Unknown"
                        }
                      />
                    )}
                  </dl>
                </section>
              )}

              {!isCancelledRegistrationStatus(selected.status) && (
                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                    Actions
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant={selected.attended ? "default" : "outline"}
                      size="sm"
                      disabled={updating}
                      onClick={() =>
                        onToggleAttended?.(selected.id, !selected.attended)
                      }
                    >
                      <Check /> {selected.attended ? "Checked in" : "Check in"}
                    </Button>

                    {showScore && selected.scoreState === "assignable" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onScore?.(selected.id)}
                      >
                        <Star /> Score
                      </Button>
                    )}

                    {showScore && selected.scoreState === "unassigned" && (
                      <>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex cursor-default items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
                              <Lock className="size-3.5" /> Can't score
                            </span>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            You're not assigned as a juror for{" "}
                            <span className="font-semibold">
                              {selected.category}
                            </span>
                            . Scoring is limited to assigned jurors — add an
                            assignment in the Jury tab to score this
                            participant.
                          </TooltipContent>
                        </Tooltip>
                        <Button variant="ghost" size="sm" onClick={onOpenJury}>
                          Assign in Jury <ArrowRight />
                        </Button>
                      </>
                    )}

                    {showScore && selected.scoreState === "no-category" && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Lock className="size-3.5" /> No category to score
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ACTIVE_REGISTRATION_STATUSES.map((s) => (
                      <Button
                        key={s}
                        size="sm"
                        variant={selected.status === s ? "secondary" : "ghost"}
                        disabled={updating}
                        onClick={() => onStatusChange?.(selected.id, s)}
                      >
                        {REGISTRATION_STATUS_LABELS[s]}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant={
                        selected.status === "cancelled_by_admin"
                          ? "secondary"
                          : "ghost"
                      }
                      disabled={updating}
                      onClick={() =>
                        onStatusChange?.(selected.id, "cancelled_by_admin")
                      }
                    >
                      {REGISTRATION_STATUS_LABELS.cancelled_by_admin}
                    </Button>
                  </div>
                </div>
              )}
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
