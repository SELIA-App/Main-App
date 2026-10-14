import { Cell, Pie, PieChart, Tooltip } from "recharts";

export type DonutSlice = {
  label: string;
  value: number;
  /** A theme token (`var(--chart-n)`); unknown buckets use `UNKNOWN_SLICE_COLOR`. */
  color: string;
};

/** The neutral fill for "not specified" buckets — never a categorical hue. */
export const UNKNOWN_SLICE_COLOR = "var(--muted-foreground)";

/**
 * Legacy's small Chart.js doughnut beside a stat card's counts (По пол,
 * По тип храна). The labelled rows stay the readable source — the swatch
 * ties each to its slice, so identity is never color alone — and the donut
 * adds the at-a-glance proportion legacy's marketing screenshots used.
 */
export function DonutStat({ slices }: { slices: DonutSlice[] }) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const visible = slices.filter((s) => s.value > 0);

  return (
    <div className="flex items-center justify-between gap-3">
      <dl className="min-w-0 flex-1 space-y-1 text-sm">
        {slices.map((s) => (
          <div key={s.label} className="flex items-center justify-between gap-2">
            <dt className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-sm"
                style={{ background: s.color }}
              />
              <span className="truncate">{s.label}</span>
            </dt>
            <dd className="font-medium tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      {total > 0 ? (
        <PieChart width={96} height={96} aria-hidden>
          <Pie
            data={visible}
            dataKey="value"
            nameKey="label"
            innerRadius={26}
            outerRadius={46}
            // A 2px surface gap between neighbouring slices.
            stroke="var(--card)"
            strokeWidth={2}
            isAnimationActive={false}
          >
            {visible.map((s) => (
              <Cell key={s.label} fill={s.color} />
            ))}
          </Pie>
          <Tooltip
            // The donut is only 96px: pin the tooltip above it instead of
            // covering the ring it describes.
            allowEscapeViewBox={{ x: true, y: true }}
            position={{ x: 0, y: -52 }}
            wrapperStyle={{ zIndex: 10, whiteSpace: "nowrap" }}
            formatter={(value: number, label: string) => [
              `${value} (${Math.round((value / total) * 100)}%)`,
              label,
            ]}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              color: "var(--popover-foreground)",
              fontSize: 12,
            }}
            itemStyle={{ color: "var(--popover-foreground)" }}
          />
        </PieChart>
      ) : null}
    </div>
  );
}
