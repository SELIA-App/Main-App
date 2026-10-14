import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type TimelinePoint = { date: string; count: number; cumulative: number };

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 11 };

/**
 * Legacy's `Времева линия на регистрациите` line chart: registrations per day.
 * One series, so no legend — the section heading names it. The running total
 * is a different scale, so it rides in the tooltip rather than a second axis;
 * the table below the chart stays the exact-numbers view.
 */
export function RegistrationTimelineChart({ data }: { data: TimelinePoint[] }) {
  return (
    <div className="h-56 w-full rounded-lg border border-border bg-card p-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="date"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            minTickGap={24}
          />
          <YAxis
            allowDecimals={false}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as TimelinePoint | undefined;
              if (!active || !point) return null;
              return (
                <div className="rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
                  <div className="font-semibold">{point.date}</div>
                  <div>Регистрации: {point.count}</div>
                  <div className="text-muted-foreground">
                    Общо до момента: {point.cumulative}
                  </div>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="count"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={data.length <= 31 ? { r: 3, strokeWidth: 0, fill: "var(--chart-1)" } : false}
            activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
