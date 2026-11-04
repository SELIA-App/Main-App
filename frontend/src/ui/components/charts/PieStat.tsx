import { useState } from "react";
import { createPortal } from "react-dom";
import { Cell, Pie, PieChart, Sector, Tooltip, type SectorProps } from "recharts";
import type { PieSlice } from "@/ui/lib/chartColors";

/** How far the hovered slice grows outwards, in px. */
const HOVER_GROWTH = 6;
/**
 * The narrowest a slice is drawn, in degrees (≈3%), so a small part can still
 * be seen and hovered; the tooltip and „Данни“ keep its true count.
 */
const MIN_SLICE_ANGLE = 11;

/**
 * A part-to-whole chart. Hovering a slice enlarges it and shows its name, count
 * and share beside the pointer, in the page's top layer so no card clips it;
 * the numbers themselves are the block's „Данни“
 * view. `legend` adds the parts listed beside the chart. A donut shows the
 * total inside.
 */
export function PieStat({
  slices,
  donut = false,
  size = 216,
  caption,
  legend = false,
}: {
  slices: PieSlice[];
  donut?: boolean;
  size?: number;
  /** Names the chart when a card holds several. */
  caption?: string;
  legend?: boolean;
}) {
  /** The pointer in the viewport, while over the chart. */
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [hovered, setHovered] = useState<PieSlice | null>(null);
  const total = slices.reduce((n, s) => n + s.value, 0);
  const visible = slices.filter((s) => s.value > 0);
  const radius = size / 2 - HOVER_GROWTH - 2;
  const share = (value: number) => Math.round((value / total) * 100);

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
          <div
            className="relative shrink-0"
            style={{ width: size, height: size }}
            onMouseMove={(e) => setPointer({ x: e.clientX, y: e.clientY })}
            onMouseLeave={() => {
              setPointer(null);
              setHovered(null);
            }}
          >
            <PieChart width={size} height={size} aria-hidden>
              <Pie
                data={visible}
                dataKey="value"
                nameKey="label"
                innerRadius={donut ? radius * 0.58 : 0}
                outerRadius={radius}
                startAngle={90}
                endAngle={-270}
                minAngle={MIN_SLICE_ANGLE}
                // A 2px surface gap between neighbouring slices.
                stroke="var(--card)"
                strokeWidth={2}
                isAnimationActive={false}
                onMouseEnter={(_, index) => setHovered(visible[index] ?? null)}
                onMouseLeave={() => setHovered(null)}
                activeShape={(props: SectorProps) => (
                  <Sector {...props} outerRadius={(props.outerRadius ?? radius) + HOVER_GROWTH} />
                )}
              >
                {visible.map((s) => (
                  <Cell key={s.label} fill={s.color} />
                ))}
              </Pie>
              {/* Drives the hovered slice's growth; the tooltip itself is ours. */}
              <Tooltip content={() => null} isAnimationActive={false} />
            </PieChart>
            {hovered && pointer
              ? // In the page's top layer, so no card around the chart clips it.
                createPortal(
                  <PointerTooltip
                    slice={hovered}
                    share={share(hovered.value)}
                    pointer={pointer}
                  />,
                  document.body,
                )
              : null}
            {donut ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums">
                {total}
              </div>
            ) : null}
          </div>
          {legend ? (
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
                    <span className="text-xs text-muted-foreground">{share(s.value)}%</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      )}
    </figure>
  );
}

/** A slice's name, count and share beside the pointer, kept inside the window. */
function PointerTooltip({
  slice,
  share,
  pointer,
}: {
  slice: PieSlice;
  share: number;
  pointer: { x: number; y: number };
}) {
  // Past the window's right half it opens to the left of the pointer.
  const flip = pointer.x > window.innerWidth / 2;
  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-50 flex items-center gap-2 whitespace-nowrap rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md"
      style={{
        left: pointer.x + (flip ? -12 : 12),
        top: pointer.y + 12,
        transform: flip ? "translateX(-100%)" : undefined,
      }}
    >
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: slice.color }}
      />
      <span>{slice.label}</span>
      <span className="font-semibold tabular-nums">{slice.value}</span>
      <span className="tabular-nums text-muted-foreground">{share}%</span>
    </div>
  );
}
