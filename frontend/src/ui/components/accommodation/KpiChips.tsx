export interface Kpi {
  count: number;
  label: string;
  /** Tailwind classes for the chip, e.g. "bg-success/15 text-success". */
  tone?: string;
}

/**
 * The chip row directly under each screen's title, as in legacy. `label`
 * prefixes the row (e.g. "Настаняване") when a screen stacks several;
 * `className` replaces the default bottom margin.
 */
export function KpiChips({
  chips,
  label,
  className = "mb-4",
}: {
  chips: Kpi[];
  label?: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {label ? (
        <span className="w-24 shrink-0 text-xs font-medium text-muted-foreground">
          {label}
        </span>
      ) : null}
      {chips.map((c) => (
        <span
          key={c.label}
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${c.tone ?? "bg-secondary text-secondary-foreground"}`}
        >
          {c.count} {c.label}
        </span>
      ))}
    </div>
  );
}
