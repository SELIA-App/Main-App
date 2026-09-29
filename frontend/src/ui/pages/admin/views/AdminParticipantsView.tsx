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
  activeStatus,
  statusCounts,
  onFilterStatus,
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
  activeStatus?: RegistrationStatus | null;
  statusCounts?: Record<string, number>;
  onFilterStatus?: (status: RegistrationStatus | null) => void;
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
        eyebrow="Събитие"
        title="Участници"
        description="Преглеждайте регистрациите и променяйте статуса, присъствието или оценяването."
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
                placeholder="Търсене по име, идентификатор или телефон…"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
              <button
                type="button"
                onClick={() => onFilterStatus?.(null)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-colors",
                  !activeStatus && !filterLabel
                    ? "border-primary bg-primary/10 text-primary shadow-xs ring-1 ring-primary/30"
                    : "border-border/60 bg-background text-muted-foreground hover:border-border hover:bg-accent/50 hover:text-foreground",
                )}
              >
                <span>Всички</span>
                {statusCounts?.all !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                      !activeStatus && !filterLabel
                        ? "bg-primary/20 text-primary"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {statusCounts.all}
                  </span>
                )}
              </button>

              {REGISTRATION_STATUSES.map((st) => {
                const isSelected = activeStatus === st;
                const count = statusCounts?.[st];
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onFilterStatus?.(isSelected ? null : st)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary shadow-xs ring-1 ring-primary/30"
                        : "border-border/60 bg-background text-muted-foreground hover:border-border hover:bg-accent/50 hover:text-foreground",
                    )}
                  >
                    <span className={cn("size-2 shrink-0 rounded-full", STATUS_DOT[st])} />
                    <span>{REGISTRATION_STATUS_LABELS[st]}</span>
                    {count !== undefined && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                          isSelected
                            ? "bg-primary/20 text-primary"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}

              {filterLabel && (
                <button
                  type="button"
                  onClick={onClearFilter}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 font-semibold text-primary transition-colors hover:bg-primary/20"
                >
                  <span>{filterLabel}</span>
                  <X className="size-3" />
                </button>
              )}
            </div>
          </div>
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Зареждане…</p>
          ) : participants.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              {query || activeStatus || filterLabel
                ? "Няма намерени участници за избрания филтър."
                : "Все още няма регистрации за това събитие."}
            </p>
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {participants.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(p.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 border-b px-4 py-3 text-left transition-colors last:border-b-0",
                      p.id === selectedId ? "bg-accent" : "hover:bg-accent/50",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        title={`Статус: ${REGISTRATION_STATUS_LABELS[p.status]}`}
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          STATUS_DOT[p.status],
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{p.name}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {p.category} · {p.role}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge
                        variant={registrationStatusBadgeVariant(p.status)}
                        className="text-[11px] font-medium"
                      >
                        {REGISTRATION_STATUS_LABELS[p.status]}
                      </Badge>
                      <span className="font-mono text-xs text-muted-foreground">
                        {p.code}
                      </span>
                    </div>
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
              Изберете участник, за да видите подробности.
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
                <Row label="Категория" value={selected.category} />
                <Row label="Роля" value={selected.role} />
                {selected.teacherSubject !== null && (
                  <Row
                    label="Предмет на преподаване"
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
                  <h4 className="text-sm font-bold">Подробности за отказа</h4>
                  <dl className="space-y-2 text-sm">
                    <Row
                      label="Отказана от"
                      value={
                        selected.status === "cancelled_by_participant"
                          ? "Участник"
                          : "Администратор"
                      }
                    />
                    {selected.cancelledAt && (
                      <Row
                        label="Дата"
                        value={new Date(selected.cancelledAt).toLocaleString()}
                      />
                    )}
                    {selected.cancellationReason && (
                      <Row label="Причина" value={selected.cancellationReason} />
                    )}
                    {selected.status === "cancelled_by_admin" && (
                      <Row
                        label="Администратор"
                        value={
                          selected.cancellationActorName ??
                          selected.cancelledBySubject ??
                          "Неизвестен"
                        }
                      />
                    )}
                  </dl>
                </section>
              )}

              {!isCancelledRegistrationStatus(selected.status) && (
                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                    Действия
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
                      <Check /> {selected.attended ? "Присъства" : "Маркирай присъствие"}
                    </Button>

                    {showScore && selected.scoreState === "assignable" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onScore?.(selected.id)}
                      >
                        <Star /> Оцени
                      </Button>
                    )}

                    {showScore && selected.scoreState === "unassigned" && (
                      <>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex cursor-default items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
                              <Lock className="size-3.5" /> Нямате права за оценяване
                            </span>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            Не сте разпределени в журито за{" "}
                            <span className="font-semibold">
                              {selected.category}
                            </span>
                            . Оценяването е достъпно само за разпределено жури — добавете
                            разпределение в раздел „Жури“, за да оценявате този
                            участник.
                          </TooltipContent>
                        </Tooltip>
                        <Button variant="ghost" size="sm" onClick={onOpenJury}>
                          Разпредели в Жури <ArrowRight />
                        </Button>
                      </>
                    )}

                    {showScore && selected.scoreState === "no-category" && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Lock className="size-3.5" /> Няма категория за оценяване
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
