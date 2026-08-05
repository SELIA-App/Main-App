import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { ReactNode } from "react";

export interface OpsColumn<T> {
  /** Uppercase Bulgarian header, matching legacy exactly. */
  header: string;
  /** Cell renderer. Return `—` for empty values, never an empty cell. */
  cell: (row: T) => ReactNode;
  /**
   * Optional class applied to both the header and body cells, e.g. "w-32" or
   * "w-32 text-right". Only the unprefixed `w-<n>` form (Tailwind's spacing
   * scale, e.g. `w-32`) is parsed to size the CSS grid column track — forms
   * like `w-1/2`, `w-[7rem]`, `w-full`, or a responsive variant such as
   * `sm:w-32` are not recognized by the track parser and fall back to
   * `minmax(0, 1fr)` for sizing. Regardless of whether it affects sizing, the
   * whole class string is always passed through to the DOM on both cells.
   */
  className?: string;
  /**
   * Opt in to single-line clipping (`truncate`) for this column. Omit (or set
   * false) to let the cell grow to fit multi-line content — required for
   * columns like a two-line guardian name/phone or grade/role cell, where
   * forcing a single line would silently clip content.
   */
  truncate?: boolean;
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

/**
 * Derives a CSS grid track size from a column's `className`. Only recognizes
 * the unprefixed Tailwind `w-<n>` form (e.g. `w-32`, spacing scale ×0.25rem);
 * anything else — `w-1/2`, `w-[7rem]`, `w-full`, `sm:w-32`, etc. — is not
 * parsed and falls back to `minmax(0, 1fr)`. The full `className` is still
 * applied to the DOM cells regardless (see `OpsColumn.className`), so those
 * other forms just don't size the column.
 */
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
        {/* `+ 1` counts the header row, which carries aria-rowindex={1} and so
            participates in the same index sequence as the data rows below. */}
        <div
          role="table"
          aria-rowcount={rows.length + 1}
          className="w-full text-sm"
        >
          <div
            role="row"
            aria-rowindex={1}
            className="sticky top-0 z-10 grid bg-muted"
            style={{ gridTemplateColumns }}
          >
            {columns.map((c, i) => (
              <div
                role="columnheader"
                key={c.header}
                aria-colindex={i + 1}
                className={`truncate px-3 py-2 text-left text-xs font-semibold tracking-wide text-muted-foreground ${c.className ?? ""}`}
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
                  data-index={v.index}
                  ref={virtualizer.measureElement}
                  aria-rowindex={v.index + 2}
                  className={`absolute left-0 grid w-full items-center border-b border-border ${rowTint?.(row) ?? ""}`}
                  style={{
                    transform: `translateY(${v.start}px)`,
                    gridTemplateColumns,
                  }}
                >
                  {columns.map((c, i) => (
                    <div
                      role="cell"
                      key={c.header}
                      aria-colindex={i + 1}
                      className={`px-3 py-2 align-middle ${c.truncate ? "truncate" : ""} ${c.className ?? ""}`}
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
