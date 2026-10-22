import { AlertCircle, ArrowRight, Check } from "lucide-react";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { RelativeTime } from "@/ui/components/RelativeTime";
import { Button } from "@/ui/components/ui/button";
import { SectionCard } from "@/ui/components/ui/section-card";
import { cn } from "@/lib/utils";

export interface OverviewStat {
  key: string;
  label: string;
  value: number | string;
  tone?: "default" | "success" | "warning" | "destructive";
  hint?: string;
}

export interface ChecklistItem {
  key: string;
  label: string;
  done: boolean;
}

export interface ActivityItem {
  /** The registration code, shown first in monospace. */
  code?: string;
  /** Who — a participant's name (or id). */
  who: string;
  /** What happened, e.g. „регистрация“. */
  what: string;
  /** ISO timestamp; shown relatively, exact on hover. */
  at: string;
}

/**
 * Event overview as a command center: KPIs double as jump-offs to filtered
 * views, a readiness checklist surfaces what's left to set up, and recent
 * activity gives a pulse — instead of static number cards.
 */
export function AdminOverviewView({
  stats,
  checklist,
  activity,
  onSelectStat,
  onSetup,
}: {
  stats: OverviewStat[];
  checklist: ChecklistItem[];
  activity: ActivityItem[];
  onSelectStat?: (key: string) => void;
  onSetup?: (key: string) => void;
}) {
  const remaining = checklist.filter((c) => !c.done).length;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Събитие" title="Преглед" />


      {/* Actionable KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => onSelectStat?.(s.key)}
            className="group rounded-xl border bg-card p-5 text-left transition-colors hover:border-primary/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{s.label}</span>
              <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <div
              className={cn(
                "mt-3 text-3xl font-black tracking-tight",
                s.tone === "success" && "text-[var(--success)]",
                s.tone === "warning" && "text-[var(--warning)]",
                s.tone === "destructive" && "text-[var(--destructive)]",
              )}
            >
              {s.value}
            </div>
            {s.hint ? (
              <div className="mt-1 text-xs font-semibold text-primary">
                {s.hint}
              </div>
            ) : null}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        {/* Readiness checklist */}
        <SectionCard
          title={
            <span className="flex items-center gap-2">
              Готовност
              {remaining > 0 ? (
                <span className="rounded-full bg-[color-mix(in_oklab,var(--warning)_16%,transparent)] px-2 py-0.5 text-xs font-bold text-[var(--warning)]">
                  {remaining} оставащи
                </span>
              ) : (
                <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-2 py-0.5 text-xs font-bold text-[var(--success)]">
                  готово
                </span>
              )}
            </span>
          }
        >
          <ul className="space-y-3">
            {checklist.map((c) => (
              <li key={c.label} className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full",
                    c.done
                      ? "bg-[var(--success)] text-white"
                      : "border-2 border-muted-foreground/40",
                  )}
                >
                  {c.done ? (
                    <Check className="size-3" />
                  ) : (
                    <AlertCircle className="size-3 text-muted-foreground" />
                  )}
                </span>
                <span
                  className={cn(
                    "text-sm",
                    c.done
                      ? "text-muted-foreground line-through"
                      : "font-medium",
                  )}
                >
                  {c.label}
                </span>
                {!c.done && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    onClick={() => onSetup?.(c.key)}
                  >
                    Настрой
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>

        {/* Recent activity */}
        <SectionCard title="Скорошна активност">
          {/* Shared columns (code · who · what · when) via subgrid, so every
              row lines up without being a table. */}
          <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-4 text-sm">
            {activity.map((a, i) => (
              <li
                key={i}
                className="col-span-full grid grid-cols-subgrid items-baseline border-b border-border/60 py-2.5 last:border-b-0"
              >
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {a.code ?? ""}
                </span>
                <span className="truncate font-medium" title={a.who}>
                  {a.who}
                </span>
                <span className="text-muted-foreground">{a.what}</span>
                <RelativeTime
                  value={a.at}
                  withPrefix
                  className="text-right text-xs tabular-nums text-muted-foreground"
                />
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
