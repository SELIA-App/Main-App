import { useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

/**
 * Module augmentation (not a cast) for the one bit of per-column config this
 * table needs beyond what `ColumnDef` already offers: opt-in single-line
 * clipping. Mirrors the legacy `OpsColumn.truncate` flag, just relocated onto
 * TanStack's own `meta` bag so it's typed through the library's declaration
 * merging instead of a hand-rolled prop.
 */
declare module "@tanstack/react-table" {
  interface ColumnMeta<TData, TValue> {
    /**
     * Opt in to single-line clipping (`truncate`) for this column's body
     * cells. Omit (or set false) to let the cell grow to fit multi-line
     * content — required for columns like a two-line guardian name/phone or
     * grade/role cell, where forcing a single line would silently clip
     * content. No column currently opts in (same as legacy).
     */
    truncate?: boolean;
  }
}

interface OpsTableProps<T> {
  columns: ColumnDef<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Tailwind classes tinting the row, e.g. from ARRIVAL_ROW_TINT. */
  rowTint?: (row: T) => string;
  /** Shown when `rows` is empty after filtering. */
  emptyLabel?: string;
}

const ROW_HEIGHT = 56;

/**
 * Derives a CSS grid track size from a column's declared `size` (px,
 * TanStack's own column-sizing field). Columns that don't declare `size`
 * stay flexible (`minmax(0, 1fr)`) — this replaces the old `w-<n>`
 * className-parsing hack with an explicit, honest signal instead of a regex
 * that silently ignored any width form other than unprefixed `w-<n>`.
 *
 * Reads the `size` straight off the `columns` prop (the raw `ColumnDef`s),
 * not `column.getSize()`: TanStack's resolved column def always merges in a
 * default `size` of 150 for any column that doesn't declare one, which would
 * make every "flexible" column look explicitly sized at 150px.
 */
function widthTrack(size: number | undefined): string {
  return size === undefined ? "minmax(0, 1fr)" : `${size}px`;
}

function SortIcon({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc") return <ArrowUp aria-hidden="true" className="size-3.5" />;
  if (direction === "desc")
    return <ArrowDown aria-hidden="true" className="size-3.5" />;
  return <ArrowUpDown aria-hidden="true" className="size-3.5 opacity-50" />;
}

/**
 * The shared table for the five row screens.
 *
 * Deliberately NOT paginated: legacy renders every row and staff work by typing
 * in the search box and scanning, so paging would break the one workflow this
 * module exists to preserve. Virtualization keeps that affordable — filtering
 * still runs over the full row set (by the caller, before `rows` reaches this
 * component), only rendering is windowed. Built on TanStack Table's headless
 * core (`getCoreRowModel` + `getSortedRowModel`) purely for row modeling and
 * sorting — there is deliberately no `getPaginationRowModel` here, and never
 * should be. A separate paginated `DataTable` (`ui/components/ui/data-table.tsx`)
 * exists for the admin console; it is not used here.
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
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId: rowKey,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const tableRows = table.getRowModel().rows;

  const virtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const gridTemplateColumns = columns.map((c) => widthTrack(c.size)).join(" ");

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  const headerGroup = table.getHeaderGroups()[0];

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
            {headerGroup?.headers.map((header, i) => {
              const canSort = header.column.getCanSort();
              const sortDirection = header.column.getIsSorted();
              const label = flexRender(
                header.column.columnDef.header,
                header.getContext(),
              );
              return (
                <div
                  role="columnheader"
                  key={header.id}
                  aria-colindex={i + 1}
                  aria-sort={
                    !canSort
                      ? undefined
                      : sortDirection === "asc"
                        ? "ascending"
                        : sortDirection === "desc"
                          ? "descending"
                          : "none"
                  }
                  className="truncate px-3 py-2 text-left text-xs font-semibold tracking-wide text-muted-foreground"
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      <span>{label}</span>
                      <SortIcon direction={sortDirection} />
                    </button>
                  ) : (
                    label
                  )}
                </div>
              );
            })}
          </div>
          <div
            style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}
          >
            {virtualizer.getVirtualItems().map((v) => {
              const row = tableRows[v.index];
              return (
                <div
                  role="row"
                  key={row.id}
                  data-index={v.index}
                  ref={virtualizer.measureElement}
                  aria-rowindex={v.index + 2}
                  className={`absolute left-0 grid w-full items-center border-b border-border ${rowTint?.(row.original) ?? ""}`}
                  style={{
                    transform: `translateY(${v.start}px)`,
                    gridTemplateColumns,
                  }}
                >
                  {row.getVisibleCells().map((cell, i) => (
                    <div
                      role="cell"
                      key={cell.id}
                      aria-colindex={i + 1}
                      className={`px-3 py-2 align-middle ${cell.column.columnDef.meta?.truncate ? "truncate" : ""}`}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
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
