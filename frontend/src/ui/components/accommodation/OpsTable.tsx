import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { ReactNode } from "react";

export interface OpsColumn<T> {
  /** Uppercase Bulgarian header, matching legacy exactly. */
  header: string;
  /** Cell renderer. Return `—` for empty values, never an empty cell. */
  cell: (row: T) => ReactNode;
  /** Optional fixed width class, e.g. "w-32". */
  className?: string;
}

interface OpsTableProps<T> {
  columns: OpsColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Tailwind classes tinting the row, e.g. from ARRIVAL_ROW_TINT. */
  rowTint?: (row: T) => string;
  /** Shown when `rows` is empty after filtering. */
  emptyLabel?: string;
}

const ROW_HEIGHT = 56;

/** Extracts a Tailwind `w-<n>` value (in rem) for a fixed-width column track. */
function widthTrack(className: string | undefined): string {
  const match = className?.match(/(?:^|\s)w-(\d+)(?:\s|$)/);
  return match ? `${Number(match[1]) * 0.25}rem` : "minmax(0, 1fr)";
}

/**
 * The shared table for the five row screens.
 *
 * Deliberately NOT paginated: legacy renders every row and staff work by typing
 * in the search box and scanning, so paging would break the one workflow this
 * module exists to preserve. Virtualization keeps that affordable — filtering
 * still runs over the full row set, only rendering is windowed.
 *
 * Built on CSS grid rather than a `<table>`: an earlier `<table>` + absolutely
 * positioned flex-row prototype was measured in the browser and found to
 * misalign — the header's column widths come from the table auto-layout
 * algorithm (based on the single in-flow `<thead>` row), while `flex-1` body
 * cells split width evenly, and the two never agreed (e.g. header column 4 at
 * x=937/w=128 vs. body cell at x=825/w=200). Grid avoids the split: the header
 * row and every virtual body row share one literal `gridTemplateColumns` track
 * list, so a column's width is defined once and used identically everywhere.
 * `role="table"`/`row`/`columnheader`/`cell` preserve the accessibility
 * semantics a real `<table>` would give for free.
 */
export function OpsTable<T>({
  columns,
  rows,
  rowKey,
  rowTint,
  emptyLabel = "Няма резултати",
}: OpsTableProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const gridTemplateColumns = columns.map((c) => widthTrack(c.className)).join(" ");

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div ref={scrollRef} className="max-h-[70vh] overflow-auto">
        <div role="table" className="w-full text-sm">
          <div
            role="row"
            className="sticky top-0 z-10 grid bg-muted"
            style={{ gridTemplateColumns }}
          >
            {columns.map((c) => (
              <div
                role="columnheader"
                key={c.header}
                className="truncate px-3 py-2 text-left text-xs font-semibold tracking-wide text-muted-foreground"
              >
                {c.header}
              </div>
            ))}
          </div>
          <div
            style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}
          >
            {virtualizer.getVirtualItems().map((v) => {
              const row = rows[v.index];
              return (
                <div
                  role="row"
                  key={rowKey(row)}
                  className={`absolute left-0 grid w-full items-center border-b border-border ${rowTint?.(row) ?? ""}`}
                  style={{
                    height: `${v.size}px`,
                    transform: `translateY(${v.start}px)`,
                    gridTemplateColumns,
                  }}
                >
                  {columns.map((c) => (
                    <div
                      role="cell"
                      key={c.header}
                      className="truncate px-3 py-2 align-middle"
                    >
                      {c.cell(row)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        {rows.length} записа
      </div>
    </div>
  );
}
