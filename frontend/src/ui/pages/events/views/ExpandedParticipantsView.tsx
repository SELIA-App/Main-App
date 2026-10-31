import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Minimize2 } from "lucide-react";
import { Button } from "@/ui/components/ui/button";
import { useSidebar } from "@/ui/components/ui/sidebar-context";
import {
  expandedTableView,
  type ExpandedTableConfig,
} from "@/ui/lib/expandedParticipantTable";
import {
  ParticipantDetailsSheet,
  type AdminParticipant,
  type ParticipantDetailsActions,
} from "./AdminParticipantsView";

const ROW_HEIGHT = 40;

/**
 * Closes the sidebar while the expanded table is open and reopens it on the
 * way out if it was open before.
 */
function useCollapsedSidebar() {
  const { open, setOpen } = useSidebar();
  const collapse = useEffectEvent(() => {
    if (open) setOpen(false);
    return open;
  });
  const reopen = useEffectEvent(() => setOpen(true));
  useEffect(() => {
    if (collapse()) return () => reopen();
  }, []);
}

/**
 * The expanded participant table: the whole workspace, with its controls
 * above the table. Its configuration comes from the URL and is independent of
 * the simple table's.
 */
export function ExpandedParticipantsView({
  config,
  participants,
  loading,
  error,
  onClose,
  ...details
}: ParticipantDetailsActions & {
  config: ExpandedTableConfig;
  /** Every participant row the viewer may see, cancelled ones included. */
  participants: AdminParticipant[];
  loading?: boolean;
  error?: string;
  onClose: () => void;
}) {
  useCollapsedSidebar();
  const view = useMemo(() => expandedTableView(config, participants), [config, participants]);
  const columns = useMemo<ColumnDef<AdminParticipant>[]>(
    () => view.columns.map((column) => ({
      id: column.id,
      header: column.label,
      size: column.size,
      accessorFn: column.value,
    })),
    [view.columns],
  );
  const table = useReactTable({
    data: view.rows,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });
  const rows = table.getRowModel().rows;
  const scrollElement = useRef<HTMLDivElement | null>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollElement.current,
    getItemKey: (index) => rows[index]?.id ?? index,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });
  const [openedId, setOpenedId] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const opened = participants.find((row) => row.id === openedId) ?? null;
  const gridTemplateColumns = `${table.getVisibleLeafColumns().map((column) => `${column.getSize()}px`).join(" ")} minmax(0, 1fr)`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-extrabold tracking-tight">Участници</h1>
        {!loading && !error && (
          <p aria-live="polite" className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{view.rows.length}</span> активни регистрации
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="ml-auto gap-1.5 font-medium"
        >
          <Minimize2 className="size-4" />
          Затвори разширения изглед
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card">
        {error ? (
          <p role="alert" className="p-6 text-sm text-destructive">{error}</p>
        ) : loading ? (
          <p className="p-6 text-sm text-muted-foreground">Зареждане…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">Няма активни регистрации за това събитие.</p>
        ) : (
          <div
            ref={scrollElement}
            tabIndex={0}
            role="region"
            aria-label="Таблица с участници"
            className="min-h-0 flex-1 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <div
              role="table"
              aria-label="Участници"
              aria-rowcount={rows.length + 1}
              className="text-sm"
              style={{ minWidth: table.getTotalSize() }}
            >
              <div
                role="row"
                aria-rowindex={1}
                className="sticky top-0 z-10 grid border-b bg-muted"
                style={{ gridTemplateColumns }}
              >
                {table.getHeaderGroups()[0]?.headers.map((header, index) => (
                  <div
                    key={header.id}
                    role="columnheader"
                    aria-colindex={index + 1}
                    className="truncate px-3 py-2 text-left text-xs font-semibold text-muted-foreground"
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </div>
                ))}
              </div>
              <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
                {virtualizer.getVirtualItems().map((item) => {
                  const row = rows[item.index]!;
                  return (
                    <div
                      key={row.id}
                      role="row"
                      aria-rowindex={item.index + 2}
                      className="absolute left-0 grid w-full items-center border-b hover:bg-accent/50"
                      style={{
                        height: ROW_HEIGHT,
                        transform: `translateY(${item.start}px)`,
                        gridTemplateColumns,
                      }}
                    >
                      {row.getVisibleCells().map((cell, index) => {
                        const value = cell.getValue<string | number | null>();
                        const text = value === null || value === "" ? "—" : String(value);
                        return (
                          <div
                            key={cell.id}
                            role="cell"
                            aria-colindex={index + 1}
                            title={text}
                            className="truncate px-3"
                            data-ph-mask={cell.column.id === "name" || undefined}
                          >
                            {cell.column.id === "name" ? (
                              <button
                                type="button"
                                aria-label={`Отвори детайлите за ${text}`}
                                className="max-w-full truncate rounded-sm text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={(event) => {
                                  openerRef.current = event.currentTarget;
                                  setOpenedId(row.id);
                                }}
                              >
                                {text}
                              </button>
                            ) : text}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <ParticipantDetailsSheet
        selected={opened}
        onClose={() => setOpenedId(null)}
        returnFocusRef={openerRef}
        {...details}
      />
    </div>
  );
}
