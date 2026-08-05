export interface Kpi {
  count: number;
  label: string;
  /** Tailwind classes for the chip, e.g. "bg-success/15 text-success". */
  tone?: string;
}

/** The chip row directly under each screen's title, as in legacy. */
export function KpiChips({ chips }: { chips: Kpi[] }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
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
