import { Check } from "lucide-react";
import type { RegistrationStatus } from "@/core/entities";
import { REGISTRATION_STATUS_LABELS } from "@/core/entities";
import { cn } from "@/lib/utils";

/**
 * Horizontal progress track for a registration:
 * Подадена → Потвърдена/В изчакване → optional Чек-ин. Cancelled renders as a pill.
 */
export function StatusTrack({
  status,
  attended = false,
  showCheckIn = true,
}: {
  status: RegistrationStatus;
  attended: boolean;
  showCheckIn?: boolean;
}) {
  if (status === "cancelled_by_participant") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-destructive/40 bg-destructive/5 px-3 py-1 text-sm font-semibold text-destructive">
        {REGISTRATION_STATUS_LABELS[status]}
      </span>
    );
  }

  if (status === "cancelled_by_admin") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-destructive px-3 py-1 text-sm font-bold text-white shadow-sm">
        {REGISTRATION_STATUS_LABELS[status]}
      </span>
    );
  }

  const confirmed = status === "confirmed";
  const steps = [
    { label: "Подадена", done: true, current: false },
    {
      label: confirmed ? "Потвърдена" : "В изчакване",
      done: confirmed,
      current: !confirmed,
    },
    ...(showCheckIn ? [{ label: "Чек-ин", done: attended, current: confirmed && !attended }] : []),
  ];

  return (
    <ol className="flex items-center w-full">
      {steps.map((s, i) => (
        <li key={s.label} className="flex flex-1 items-center last:flex-none">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                s.done && "bg-primary text-primary-foreground",
                s.current && !s.done && "border-2 border-primary text-primary",
                !s.done && !s.current && "bg-muted text-muted-foreground",
              )}
            >
              {s.done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span
              className={cn(
                "text-xs font-semibold",
                s.done || s.current
                  ? "text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {s.label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <span
              className={cn(
                "mx-3 h-px flex-1",
                s.done ? "bg-primary/40" : "bg-border",
              )}
            />
          )}
        </li>
      ))}
    </ol>
  );
}
