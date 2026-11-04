import { Cell, Pie, PieChart, Tooltip } from "recharts";
import type { PieSlice } from "@/ui/lib/chartColors";

/**
 * A part-to-whole chart with its legend: every part with a count and share,
 * so a part is never told by colour alone. A donut shows the total inside.
 */
export function PieStat({
  slices,
  donut = false,
  size = 168,
  caption,
}: {
  slices: PieSlice[];
  donut?: boolean;
  size?: number;
  /** Names the chart when a card holds several. */
  caption?: string;
}) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const visible = slices.filter((s) => s.value > 0);
  const radius = size / 2 - 2;

  return (
    <figure className="space-y-2">
      {caption ? (
        <figcaption className="text-sm font-semibold text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">Няма данни.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <PieChart width={size} height={size} aria-hidden>
              <Pie
                data={visible}
                dataKey="value"
                nameKey="label"
                innerRadius={donut ? radius * 0.58 : 0}
                outerRadius={radius}
                startAngle={90}
                endAngle={-270}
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
            {donut ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums">
                {total}
              </div>
            ) : null}
          </div>
          <dl className="min-w-40 flex-1 space-y-1 text-sm">
            {visible.map((s) => (
              <div key={s.label} className="flex items-center justify-between gap-3">
                <dt className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-sm"
                    style={{ background: s.color }}
                  />
                  <span className="break-words">{s.label}</span>
                </dt>
                <dd className="shrink-0 tabular-nums">
                  <span className="font-semibold">{s.value}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    {Math.round((s.value / total) * 100)}%
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </figure>
  );
}
