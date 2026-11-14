import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { useIsMobile } from "@/ui/hooks/use-mobile";
import { TABLE_MIN_HEIGHT, useFitToViewport } from "@/ui/hooks/useFitToViewport";
import { Button } from "@/ui/components/ui/button";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ColumnDef, Row, SortingState, Table } from "@tanstack/react-table";
import { useVirtualizer, useWindowVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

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
  /**
   * Classes of a layer drawn over the whole row, above the frozen column, e.g.
   * a highlight ring. Unlike `rowTint` it is not repeated on the frozen cell,
   * so the row gets one outline, not two.
   */
  rowOverlay?: (row: T) => string;
  /**
   * The row under the mouse is lightly shaded, frozen column included, so the
   * eye keeps to one row across a wide table.
   */
  hoverRows?: boolean;
  /** Shown when `rows` is empty after filtering. */
  emptyLabel?: string;
  /**
   * The column that identifies a row, used as the heading of each phone card.
   *
   * Defaults to the first column, which is right for the screens that lead
   * with ID or ИМЕ — but not for `Участници` (leads with КЛАС) or
   * `Регистратура` (leads with СТАТУС), where the leading column is a fact
   * about the row rather than the row's name. A card titled `11 · Ученик`
   * identifies nothing, so those screens name their column explicitly. The
   * desktop column order is untouched either way: this only chooses a
   * heading, it does not reorder anything.
   */
  primaryColumnId?: string;
  /**
   * Splits the rows into collapsible groups shown inside the table, each
   * under its own heading row. Rows keep the table's sort within a group.
   */
  groups?: OpsTableGroups<T>;
  /**
   * The sort, when the screen keeps it (e.g. in the URL); with it, the
   * headers and the phone's sort control report changes to `onSortingChange`.
   * Absent: the table keeps its own.
   */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  /**
   * The table ends at the window's bottom (at least `TABLE_MIN_HEIGHT`)
   * instead of at 70% of it, so the page does not scroll as well.
   */
  fitToViewport?: boolean;
  /**
   * With `fitToViewport`, the least height instead of `TABLE_MIN_HEIGHT`: a
   * lower one keeps a short window from scrolling the page as well.
   */
  fitMinHeight?: number;
}

export interface OpsTableGroups<T> {
  /** The group a row belongs to. */
  keyOf: (row: T) => string;
  /** Every group key, in display order. */
  order: string[];
  /** The heading's label. */
  label: (key: string) => ReactNode;
  /** Shown beside the label, outside the collapse toggle (counts, a checkbox). */
  extra?: (key: string, rows: T[]) => ReactNode;
}

/** A virtualized line: a group heading or a data row. */
type Item<T> =
  | { kind: "group"; key: string; rows: T[] }
  | { kind: "row"; row: Row<T> };

const GROUP_ROW_HEIGHT = 40;

const ROW_HEIGHT = 56;

/**
 * Seed height for a phone card, derived from the column count rather than
 * fixed: a card carries one labelled row per non-primary column, and the
 * screens range from eight columns to `Всички данни`'s twenty-nine, so no
 * single number is close for both. Every card is still measured once
 * rendered — the estimate only decides how far the page's scroll height is
 * wrong before that happens, and a flat guess of half the real height made
 * the scrollbar visibly jump while scrolling (11168px → 16838px over one
 * pass of a 40-row list).
 *
 * Calibrated in the browser: ~72px of card chrome (padding, heading, list
 * margin) plus ~44px per field.
 */
const CARD_CHROME = 72;
const CARD_FIELD_HEIGHT = 44;

/**
 * Floor width (px) for a column that declares no `size`.
 *
 * Without a floor, `minmax(0, 1fr)` lets every flexible column shrink to
 * nothing: `Всички данни` has 29 such columns, so on a 1246px viewport each
 * one resolved to ~43px and the table rendered as overlapping, unreadable
 * fragments — and, because nothing ever exceeded the container, the scroll
 * container had nothing to scroll. The floor is what turns "too many columns"
 * into "scroll sideways" instead of "crush everything".
 *
 * 150px is deliberately the narrowest width this module's content still
 * reads at, not a comfortable one — it fits a full `+359 88 123 4567` phone
 * number on one line and the longest single word in any header
 * (`ПРИДРУЖИТЕЛ`). Set higher, the floor would start forcing a scrollbar on
 * screens that could have fitted the table (Регистратура's 11 columns come to
 * 1584px at a 160px floor against a 1568px content box — 16px of scroll for
 * nothing). The floor is for the case where the columns genuinely cannot
 * fit; everything above it is left to `1fr`.
 */
const MIN_FLEX_COLUMN_WIDTH = 150;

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

/**
 * The narrowest the whole track list may render at, i.e. the sum of each
 * column's declared `size` (or `MIN_FLEX_COLUMN_WIDTH` for a flexible one).
 *
 * Applied as `min-width` on the grid's container rather than baked into the
 * tracks as `minmax(150px, 1fr)`. Both give the same widths, but the
 * container form also makes the *element* that wide — so the sticky header's
 * background, every row's bottom border and every `rowTint` span the full
 * scrollable width instead of stopping at the viewport edge and leaving bare
 * background under the scrolled-to columns.
 */
function minTableWidth(columns: { size?: number }[]): number {
  return columns.reduce((sum, c) => sum + (c.size ?? MIN_FLEX_COLUMN_WIDTH), 0);
}

/**
 * Classes that freeze a row's first cell against the left edge while the rest
 * of the row scrolls under it — so a row scrolled 3000px right is still
 * identifiable (`Всички данни` is 29 columns wide; without this the only
 * thing on screen is anonymous values).
 *
 * **`sm:` and up only.** The frozen column costs its full width permanently,
 * and on a 320px phone the first column of `В автобуса` (ИМЕ, 208px) would
 * leave 78px to scroll in — worse than not freezing at all. Below `sm` the
 * cell is an ordinary one and the container's left edge shadow (also `sm:`
 * gated, the other way round) marks the overflow instead.
 *
 * `z-10` is scoped, not global: each body row establishes its own stacking
 * context (it carries a `transform`), so this cannot lift above the header
 * row — which is what keeps the frozen column sliding *under* the sticky
 * header on vertical scroll rather than over it.
 */
const FROZEN_CELL = "sm:sticky sm:left-0 sm:z-10";

/**
 * Wires up a scroll container and reports whether content is hidden off its
 * left/right edge, so the caller can draw an edge shadow.
 *
 * Needed because the horizontal scrollbar is the only signal that columns
 * continue past the viewport, and on macOS (and any touch device) that
 * scrollbar is an overlay that fades out when idle — so a table with 29
 * columns looks, at rest, exactly like a table with 8.
 *
 * Returns a **callback ref**, not an effect over a `useRef`: the table
 * unmounts its scroll container whenever `rows` empties out (the early
 * return below renders the empty card instead), and an effect keyed on the
 * ref object alone would not re-run when the container came back, leaving
 * the listeners permanently detached. A callback ref runs on every
 * attach/detach by construction. It also mirrors the node into `mirror`, so
 * the virtualizer's `getScrollElement` keeps reading the same element.
 */
function useEdgeOverflow(mirror: React.RefObject<HTMLDivElement | null>) {
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = useCallback((el: HTMLDivElement) => {
    const max = el.scrollWidth - el.clientWidth;
    setEdges((prev) => {
      // The `1`s absorb the sub-pixel remainder a fractional layout leaves
      // behind, which would otherwise strand a shadow on a table that is
      // already scrolled fully to its end.
      const next = { left: el.scrollLeft > 1, right: el.scrollLeft < max - 1 };
      return prev.left === next.left && prev.right === next.right ? prev : next;
    });
  }, []);

  const scrollRef = useCallback(
    (el: HTMLDivElement | null) => {
      mirror.current = el;
      if (!el) return;
      const onChange = () => measure(el);
      onChange();
      el.addEventListener("scroll", onChange, { passive: true });
      // Observing the inner grid as well as the box catches a column set
      // changing width without the box itself resizing.
      const observer = new ResizeObserver(onChange);
      observer.observe(el);
      if (el.firstElementChild) observer.observe(el.firstElementChild);
      return () => {
        mirror.current = null;
        el.removeEventListener("scroll", onChange);
        observer.disconnect();
      };
    },
    [mirror, measure],
  );

  return { scrollRef, edges };
}

/**
 * A column's header as plain text, for the places that need a label rather
 * than a rendered header cell — the card's `<dt>`s and the sort select.
 *
 * Narrowed, not cast: `ColumnDef.header` also admits a render function, and
 * that variant takes a `HeaderContext` a body cell cannot supply. Every
 * column in this module uses a string header, so a future function header
 * degrades to the column id instead of type-erroring or rendering wrong.
 */
function headerLabel<T>(column: { id: string; columnDef: ColumnDef<T> }): string {
  return typeof column.columnDef.header === "string"
    ? column.columnDef.header
    : column.id;
}

/**
 * Sorting for the card list.
 *
 * The grid puts sorting on the column headers, which the card layout does not
 * have — so without this, going to a phone would silently drop the feature.
 * A select of the sortable columns plus a direction toggle, both at 44px.
 */
function MobileSortControl<T>({ table }: { table: Table<T> }) {
  const selectId = useId();
  const sortable = table.getAllLeafColumns().filter((c) => c.getCanSort());
  const active = table.getState().sorting[0];

  if (sortable.length === 0) return null;

  const labelOf = (id: string) => {
    const column = sortable.find((c) => c.id === id);
    return column ? headerLabel(column) : id;
  };

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={selectId} className="sr-only">
        Подреждане
      </label>
      <select
        id={selectId}
        className="min-h-11 w-full min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
        value={active?.id ?? ""}
        onChange={(e) =>
          table.setSorting(
            e.target.value ? [{ id: e.target.value, desc: false }] : [],
          )
        }
      >
        <option value="">Без подреждане</option>
        {sortable.map((c) => (
          <option key={c.id} value={c.id}>
            {labelOf(c.id)}
          </option>
        ))}
      </select>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-11 shrink-0"
        disabled={!active}
        aria-label={
          active?.desc ? "Подреди възходящо" : "Подреди низходящо"
        }
        onClick={() =>
          active && table.setSorting([{ id: active.id, desc: !active.desc }])
        }
      >
        <SortIcon direction={active ? (active.desc ? "desc" : "asc") : false} />
      </Button>
    </div>
  );
}

function SortIcon({ direction }: { direction: false | "asc" | "desc" }) {
  if (direction === "asc")
    return <ArrowUp aria-hidden="true" className="size-3.5" />;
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
  rowOverlay,
  hoverRows = false,
  emptyLabel = "Няма резултати",
  primaryColumnId,
  groups,
  sorting: sortingProp,
  onSortingChange,
  fitToViewport = false,
  fitMinHeight = TABLE_MIN_HEIGHT,
}: OpsTableProps<T>) {
  const scrollElement = useRef<HTMLDivElement | null>(null);
  const cardListElement = useRef<HTMLDivElement | null>(null);
  const { scrollRef, edges } = useEdgeOverflow(scrollElement);
  const fit = useFitToViewport<HTMLDivElement>(fitMinHeight);
  const setFitElement = fit.ref;
  const scrollBoxRef = useCallback(
    (el: HTMLDivElement | null) => {
      const cleanup = scrollRef(el);
      if (fitToViewport) setFitElement(el);
      return () => {
        cleanup?.();
        setFitElement(null);
      };
    },
    [scrollRef, setFitElement, fitToViewport],
  );
  const [ownSorting, setOwnSorting] = useState<SortingState>([]);
  const sorting = sortingProp ?? ownSorting;
  const isMobile = useIsMobile();

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      (onSortingChange ?? setOwnSorting)(next);
    },
    getRowId: rowKey,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const tableRows = table.getRowModel().rows;
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggleGroup = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // The sorted rows, each group's under its heading (a collapsed group keeps
  // only the heading).
  const items: Item<T>[] = (() => {
    if (!groups) return tableRows.map((row) => ({ kind: "row", row }) as const);
    const byGroup = new Map<string, Row<T>[]>();
    for (const row of tableRows) {
      const key = groups.keyOf(row.original);
      byGroup.set(key, [...(byGroup.get(key) ?? []), row]);
    }
    return groups.order.flatMap((key): Item<T>[] => {
      const rowsOf = byGroup.get(key);
      if (!rowsOf) return [];
      const heading: Item<T> = { kind: "group", key, rows: rowsOf.map((r) => r.original) };
      return collapsed.has(key)
        ? [heading]
        : [heading, ...rowsOf.map((row) => ({ kind: "row", row }) as const)];
    });
  })();

  /**
   * Measured heights are cached per row, not per position. Rows vary in
   * height (two-line cells), and keyed by index a sort kept each position's
   * old height: a reused row element doesn't resize, so it was never
   * re-measured, and taller rows overlapped the next one's border.
   */
  const getItemKey = (index: number) => {
    const item = items[index];
    if (!item) return index;
    return item.kind === "group" ? `group:${item.key}` : item.row.id;
  };

  const groupHeading = (item: Extract<Item<T>, { kind: "group" }>) => (
    <>
      <button
        type="button"
        onClick={() => toggleGroup(item.key)}
        aria-expanded={!collapsed.has(item.key)}
        className="inline-flex items-center gap-1.5 text-left font-semibold"
      >
        {collapsed.has(item.key) ? (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        )}
        {groups?.label(item.key)}
      </button>
      {groups?.extra?.(item.key, item.rows)}
    </>
  );

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElement.current,
    getItemKey,
    estimateSize: (index) =>
      items[index]?.kind === "group" ? GROUP_ROW_HEIGHT : ROW_HEIGHT,
    overscan: 12,
  });

  /**
   * The phone list scrolls the *page*, not a box inside it.
   *
   * A nested 70vh scroller is fine with a mouse and miserable on a phone —
   * it steals the browser's own overscroll and leaves the reader flicking
   * inside a window that is most of the screen anyway. `useWindowVirtualizer`
   * keeps the 600-row list affordable while the page stays the single scroll
   * surface. `scrollMargin` is what aligns its coordinate space with the
   * list's offset down the page; without it every card sits too high by the
   * height of everything above the table.
   */
  const cardVirtualizer = useWindowVirtualizer({
    count: items.length,
    getItemKey,
    estimateSize: (index) =>
      items[index]?.kind === "group"
        ? GROUP_ROW_HEIGHT + 12
        : CARD_CHROME + Math.max(0, columns.length - 1) * CARD_FIELD_HEIGHT,
    overscan: 4,
    scrollMargin: cardListElement.current?.offsetTop ?? 0,
  });

  // The group heading kept under the header: the last one scrolled past, and
  // how far the next one has pushed it up. Offsets are measured from the top
  // of the body, which the sticky header's own height cancels out of.
  const [scrollTop, setScrollTop] = useState(0);
  const pinned = (() => {
    if (!groups || isMobile) return null;
    const measured = virtualizer.measurementsCache;
    let found = -1;
    for (let i = 0; i < items.length; i++) {
      const start = measured[i]?.start;
      if (start === undefined || start >= scrollTop) break;
      if (items[i]!.kind === "group") found = i;
    }
    const item = items[found];
    if (item?.kind !== "group") return null;
    let next = found + 1;
    while (next < items.length && items[next]!.kind !== "group") next++;
    const nextStart = measured[next]?.start ?? Infinity;
    const height = measured[found]?.size ?? GROUP_ROW_HEIGHT;
    return { item, push: Math.min(0, nextStart - (scrollTop + height)) };
  })();

  const gridTemplateColumns = columns.map((c) => widthTrack(c.size)).join(" ");
  const minWidth = minTableWidth(columns);
  // Where the frozen column ends, so the divider shadow can be drawn there.
  // Only read while the table is actually overflowing, which is precisely
  // when a flexible first column has been squeezed down to the floor — so
  // this is the rendered width, not just the declared minimum.
  const frozenWidth = columns[0]?.size ?? MIN_FLEX_COLUMN_WIDTH;

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  const headerGroup = table.getHeaderGroups()[0];

  if (isMobile) {
    const primaryIndex = Math.max(
      0,
      primaryColumnId
        ? table.getAllLeafColumns().findIndex((c) => c.id === primaryColumnId)
        : 0,
    );
    return (
      <div className="space-y-3">
        <MobileSortControl table={table} />
        <div
          ref={cardListElement}
          className="relative"
          style={{ height: `${cardVirtualizer.getTotalSize()}px` }}
        >
          {cardVirtualizer.getVirtualItems().map((v) => {
            const item = items[v.index]!;
            if (item.kind === "group") {
              return (
                <div
                  key={`group:${item.key}`}
                  data-index={v.index}
                  ref={cardVirtualizer.measureElement}
                  className="absolute top-0 left-0 w-full pb-3"
                  style={{
                    transform: `translateY(${v.start - cardVirtualizer.options.scrollMargin}px)`,
                  }}
                >
                  <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/70 px-3 py-2 text-sm">
                    {groupHeading(item)}
                  </div>
                </div>
              );
            }
            const row = item.row;
            const cells = row.getVisibleCells();
            const primary = cells[primaryIndex];
            return (
              <div
                key={row.id}
                data-index={v.index}
                ref={cardVirtualizer.measureElement}
                className="absolute top-0 left-0 w-full pb-3"
                style={{
                  transform: `translateY(${v.start - cardVirtualizer.options.scrollMargin}px)`,
                }}
              >
                <article
                  className={`relative rounded-lg border border-border bg-card p-4 ${rowTint?.(row.original) ?? ""}`}
                >
                  {rowOverlay?.(row.original) ? (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 rounded-lg ${rowOverlay(row.original)}`}
                    />
                  ) : null}
                  {primary ? (
                    <h3 className="text-base font-semibold break-words">
                      {flexRender(
                        primary.column.columnDef.cell,
                        primary.getContext(),
                      )}
                    </h3>
                  ) : null}
                  {/* A description list, not a two-column grid of divs: each
                      remaining column really is a term and its value, and on a
                      narrow screen the label has to sit above the value rather
                      than beside it — a `ТЕЛЕФОН НА ПРИДРУЖИТЕЛ` label plus a
                      phone number do not share a 320px line. */}
                  <dl className="mt-3 space-y-2">
                    {cells.map((cell, i) =>
                      i === primaryIndex ? null : (
                        <div key={cell.id}>
                          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            {headerLabel(cell.column)}
                          </dt>
                          <dd className="mt-0.5 text-sm break-words">
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </dd>
                        </div>
                      ),
                    )}
                  </dl>
                </article>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">{rows.length} записа</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="relative">
        {/* `tabIndex={0}` is not decorative: once the track list can exceed the
          viewport this region genuinely scrolls, and a scrollable region has
          to be reachable by keyboard (WCAG 2.1.1) — without it the columns
          past the right edge are mouse/trackpad-only. */}
        <div
          ref={scrollBoxRef}
          tabIndex={0}
          role="group"
          aria-label="Таблица с данни — превъртете хоризонтално за още колони"
          onScroll={
            groups ? (e) => setScrollTop(e.currentTarget.scrollTop) : undefined
          }
          style={fitToViewport ? { maxHeight: fit.height } : undefined}
          className={`${fitToViewport ? "overscroll-contain" : "max-h-[70vh] overscroll-x-contain"} overflow-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none`}
        >
          {/* `+ 1` counts the header row, which carries aria-rowindex={1} and so
            participates in the same index sequence as the data rows below. */}
          <div
            role="table"
            aria-rowcount={items.length + 1}
            className="w-full text-sm"
            style={{ minWidth }}
          >
            <div className="sticky top-0 z-10">
            <div
              role="row"
              aria-rowindex={1}
              className="relative z-10 grid bg-muted"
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
                    // Wraps rather than truncates: at MIN_FLEX_COLUMN_WIDTH a
                    // label like `ТЕЛЕФОН НА ПРИДРУЖИТЕЛ` does not fit on one
                    // line, and an ellipsised header leaves the column
                    // unidentifiable — the one string in a data table the user
                    // most needs to read in full.
                      className={`px-3 py-2 text-left text-xs leading-tight font-semibold tracking-wide break-words hyphens-auto text-muted-foreground ${
                      // `bg-muted` matches the header row it sits in — a
                      // frozen cell needs its own opaque background or the
                      // columns scrolling underneath show through it.
                      i === 0 ? `${FROZEN_CELL} sm:bg-muted` : ""
                    }`}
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
            {/* The heading of the group being scrolled through stays under
                the header, pushed up by the next heading as it arrives. */}
            {pinned ? (
              <div
                className="absolute inset-x-0 top-full border-b border-border bg-muted shadow-sm"
                style={{ transform: `translateY(${pinned.push}px)` }}
              >
                <div className="flex w-fit flex-wrap items-center gap-2 px-3 py-2 text-xs sm:sticky sm:left-0">
                  {groupHeading(pinned.item)}
                </div>
              </div>
            ) : null}
            </div>
            <div
              style={{
                height: `${virtualizer.getTotalSize()}px`,
                position: "relative",
              }}
            >
              {virtualizer.getVirtualItems().map((v) => {
                const item = items[v.index]!;
                if (item.kind === "group") {
                  return (
                    <div
                      role="row"
                      key={`group:${item.key}`}
                      data-index={v.index}
                      ref={virtualizer.measureElement}
                      aria-rowindex={v.index + 2}
                      className="absolute left-0 w-full border-b border-border bg-muted/70"
                      style={{ transform: `translateY(${v.start}px)` }}
                    >
                      {/* Sticks left so the heading stays in view while the
                          columns scroll sideways. */}
                      <div
                        role="cell"
                        aria-colspan={columns.length}
                        className="flex w-fit flex-wrap items-center gap-2 px-3 py-2 text-xs sm:sticky sm:left-0"
                      >
                        {groupHeading(item)}
                      </div>
                    </div>
                  );
                }
                const row = item.row;
                const tint = rowTint?.(row.original) ?? "";
                return (
                  <div
                    role="row"
                    key={row.id}
                    data-index={v.index}
                    ref={virtualizer.measureElement}
                    aria-rowindex={v.index + 2}
                    className={`group/row absolute left-0 grid w-full items-center border-b border-border ${tint}`}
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
                        // `break-words`: a value with no break opportunity —
                        // an email address is the common one — is wider than
                        // its column and, unwrapped, paints straight over the
                        // neighbouring cell. Only affects such values; normal
                        // text still wraps on spaces. `truncate` columns clip
                        // instead and need none of this.
                        className={`px-3 py-2 align-middle ${cell.column.columnDef.meta?.truncate ? "truncate" : "break-words"} ${
                          i === 0 ? `${FROZEN_CELL} sm:bg-card` : ""
                        }`}
                      >
                        {/* The frozen cell needs an opaque background, but
                            `bg-card` alone would erase the row's tint under
                            exactly that one column. Re-applying the tint as a
                            negative-z layer reproduces the row's own stack —
                            card, then tint, then content — instead of
                            replacing it: inside the frozen cell's stacking
                            context (`sm:z-10`) a `-z-10` child paints above
                            the cell's background and below its in-flow text,
                            so the text is not tinted twice. */}
                        {i === 0 && tint ? (
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 -z-10 hidden sm:block ${tint}`}
                          />
                        ) : null}
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </div>
                    ))}
                    {hoverRows ? (
                      // Over the frozen column's opaque background too; a
                      // faint wash of the text colour, so it shows on any tint.
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-20 bg-foreground/[0.04] opacity-0 transition-opacity group-hover/row:opacity-100"
                      />
                    ) : null}
                    {rowOverlay?.(row.original) ? (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 z-20 ${rowOverlay(row.original)}`}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {/* Edge shadows, not scrollbars: they are the only at-rest cue that
            the table continues sideways on platforms with overlay
            scrollbars. `aria-hidden` + `pointer-events-none` keeps them
            decoration — the scroll region itself carries the accessible
            name, and the columns are reachable by keyboard regardless.

            Tinted with `foreground`, not black: `--foreground` inverts with
            the theme, so the same one class darkens the edge on warm paper
            and lightens it on the dark card. A black gradient reads as
            nothing at all over the dark theme's `#1c1916` card. */}
        {edges.left ? (
          <>
            {/* Two renderings of the same "content is hidden to your left"
                cue, split at the breakpoint where the frozen column turns on.
                Below `sm` nothing is frozen, so the shadow belongs on the
                container edge; at `sm` and up the frozen column already
                occupies that edge, and the honest place for the shadow is
                where content actually disappears — the frozen column's
                trailing edge. Drawn here rather than as a border on the cell
                itself so it costs no layout width and appears only while
                there is something hidden behind it.

                `z-20` clears the sticky header's `z-10`. The scroll container
                establishes no stacking context of its own, so the header
                competes directly with these overlays; without it the header
                painted over them and the divider became a bar that started
                abruptly below the header instead of a shadow running the
                column's full height. The three-stop gradient is for the same
                reason — a straight linear ramp reads as a printed band, not
                as something cast. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-20 w-5 bg-gradient-to-r from-foreground/10 via-foreground/[0.03] via-35% to-transparent sm:hidden"
            />
            <div
              aria-hidden="true"
              style={{ left: frozenWidth }}
              className="pointer-events-none absolute inset-y-0 z-20 hidden w-3 bg-gradient-to-r from-foreground/10 via-foreground/[0.03] via-35% to-transparent sm:block"
            />
          </>
        ) : null}
        {edges.right ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-5 bg-gradient-to-l from-foreground/10 via-foreground/[0.03] via-35% to-transparent"
          />
        ) : null}
      </div>
      <div className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        {rows.length} записа
      </div>
    </div>
  );
}
