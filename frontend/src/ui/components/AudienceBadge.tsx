import { UserRound } from "lucide-react";
import { SCHEDULE_AUDIENCE_LABELS, type ScheduleAudience } from "@/core/entities";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";

/** One colour per Audience, the same everywhere a group is shown as a chip. */
const AUDIENCE_COLORS: Record<ScheduleAudience, string> = {
  students:
    "border-sky-500/30 bg-sky-500/15 text-sky-900 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-300",
  teachers:
    "border-violet-500/30 bg-violet-500/15 text-violet-900 dark:border-violet-400/30 dark:bg-violet-400/15 dark:text-violet-300",
  parents:
    "border-emerald-500/30 bg-emerald-500/15 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300",
  chaperones:
    "border-amber-500/30 bg-amber-400/20 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
  jury: "border-fuchsia-500/30 bg-fuchsia-500/15 text-fuchsia-900 dark:border-fuchsia-400/30 dark:bg-fuchsia-400/15 dark:text-fuchsia-300",
  staff:
    "border-slate-500/30 bg-slate-500/15 text-slate-800 dark:border-slate-400/30 dark:bg-slate-400/15 dark:text-slate-300",
};

/** A group („Ученици“, „Жури“…) as a chip in its own colour. */
export function AudienceBadge({
  audience,
  className,
}: {
  audience: ScheduleAudience;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn(AUDIENCE_COLORS[audience], className)}>
      {SCHEDULE_AUDIENCE_LABELS[audience]}
    </Badge>
  );
}

/** The chips for an entry's groups; no groups means everyone („Всички“). */
export function AudienceBadges({
  audiences,
  className,
}: {
  audiences: readonly ScheduleAudience[];
  className?: string;
}) {
  if (audiences.length === 0) {
    return (
      <Badge variant="outline" className={className}>
        Всички
      </Badge>
    );
  }
  return audiences.map((a) => <AudienceBadge key={a} audience={a} className={className} />);
}

/** An Owner as a chip: „Отговорник: Иван Иванов“. */
export function OwnerBadge({ name, className }: { name: string; className?: string }) {
  return (
    <Badge variant="neutral" className={cn("text-foreground", className)}>
      <UserRound aria-hidden />
      <span className="text-muted-foreground">Отговорник:</span> {name}
    </Badge>
  );
}
