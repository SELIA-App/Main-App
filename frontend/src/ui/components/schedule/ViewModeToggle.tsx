import { Button } from "@/ui/components/ui/button";
import type { ScheduleViewMode } from "@/ui/hooks/useScheduleViewMode";

/** „График“ / „Списък“, shown on a desktop only. */
export function ViewModeToggle({
  value,
  onChange,
}: {
  value: ScheduleViewMode;
  onChange: (mode: ScheduleViewMode) => void;
}) {
  return (
    <div role="group" aria-label="Изглед" className="inline-flex rounded-md border p-0.5">
      {(
        [
          ["timeline", "График"],
          ["list", "Списък"],
        ] as const
      ).map(([mode, label]) => (
        <Button
          key={mode}
          type="button"
          size="sm"
          variant={value === mode ? "secondary" : "ghost"}
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
