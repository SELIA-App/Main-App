import { AlertCircle, ArrowRight, Check, FileSpreadsheet } from "lucide-react";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { SectionCard } from "@/ui/components/ui/section-card";
import { cn } from "@/lib/utils";

export interface OverviewStat {
  key: string;
  label: string;
  value: number | string;
  tone?: "default" | "success" | "warning";
  hint?: string;
}

export interface ChecklistItem {
  key: string;
  label: string;
  done: boolean;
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
  onExport,
}: {
  stats: OverviewStat[];
  checklist: ChecklistItem[];
  activity: { text: string; when: string }[];
  onSelectStat?: (key: string) => void;
  onSetup?: (key: string) => void;
  onExport?: () => void;
}) {
  const remaining = checklist.filter((c) => !c.done).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Event"
        title="Overview"
        actions={
          onExport ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExport}
              className="gap-2 font-medium border-emerald-600/30 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/30 shadow-2xs"
            >
              <FileSpreadsheet className="size-4 text-emerald-600" />
              Експорт в Excel
            </Button>
          ) : undefined
        }
      />


      {/* Actionable KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
              Readiness
              {remaining > 0 ? (
                <span className="rounded-full bg-[color-mix(in_oklab,var(--warning)_16%,transparent)] px-2 py-0.5 text-xs font-bold text-[var(--warning)]">
                  {remaining} left
                </span>
              ) : (
                <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-2 py-0.5 text-xs font-bold text-[var(--success)]">
                  ready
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
                    Setup
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>

        {/* Recent activity */}
        <SectionCard title="Recent activity">
          <ul className="space-y-3">
            {activity.map((a, i) => (
              <li key={i} className="flex items-start justify-between gap-4">
                <span className="text-sm">{a.text}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {a.when}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
