import { useMemo, useState } from "react";
import { Lock, MapPin, TriangleAlert } from "lucide-react";
import { useMoveEntry } from "@/application/schedule";
import {
  SCHEDULE_AUDIENCE_LABELS,
  type ScheduleDayView,
  type ScheduleEntryView,
} from "@/core/entities";
import {
  PX_PER_MINUTE,
  type TimelineBlock,
  axisRange,
  drawEnd,
  layoutLanes,
  movedBy,
  resizedBy,
  toClock,
  toMinutes,
} from "@/lib/scheduleTimeline";
import { ownerName } from "@/lib/scheduleFormat";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/components/ui/badge";

/** Pointer travel below this many pixels is a click, not a drag. */
const DRAG_THRESHOLD_PX = 4;

type Span = { start: number; end: number | null };

type Drag = { mode: "move" | "resize"; startY: number; deltaY: number };

function TimelineEntry({
  entry,
  block,
  lane,
  columns,
  top,
  canMove,
  override,
  detail,
  overlaps,
  onOpen,
  onCommit,
}: {
  entry: ScheduleEntryView;
  block: TimelineBlock;
  lane: number;
  columns: number;
  top: number;
  canMove: boolean;
  override: Span | undefined;
  detail: string | null | undefined;
  overlaps: boolean | undefined;
  onOpen: (() => void) | undefined;
  onCommit: (span: Span) => void;
}) {
  const withdrawn = Boolean(entry.withdrawnAt);
  const draggable = canMove && !withdrawn;
  const [drag, setDrag] = useState<Drag | null>(null);

  const preview: Span | null =
    drag && Math.abs(drag.deltaY) >= DRAG_THRESHOLD_PX
      ? drag.mode === "move"
        ? movedBy(block, drag.deltaY)
        : resizedBy(block, drag.deltaY)
      : null;
  const shown: Span = preview ?? override ?? { start: block.start, end: block.end };
  const shownBlock = { ...block, start: shown.start, end: shown.end };

  const begin = (mode: Drag["mode"]) => (event: React.PointerEvent) => {
    if (!draggable || event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ mode, startY: event.clientY, deltaY: 0 });
  };
  const track = (event: React.PointerEvent) => {
    if (!drag) return;
    setDrag({ ...drag, deltaY: event.clientY - drag.startY });
  };
  const finish = (event: React.PointerEvent) => {
    if (!drag) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    const result =
      Math.abs(drag.deltaY) >= DRAG_THRESHOLD_PX
        ? drag.mode === "move"
          ? movedBy(block, drag.deltaY)
          : resizedBy(block, drag.deltaY)
        : null;
    setDrag(null);
    if (!result) {
      if (drag.mode === "move") onOpen?.();
      return;
    }
    if (result.start !== block.start || result.end !== block.end) onCommit(result);
  };

  const heightMinutes = drawEnd(shownBlock) - shownBlock.start;
  const range = shown.end
    ? `${toClock(shown.start)}–${toClock(shown.end)}`
    : toClock(shown.start);

  return (
    <div
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={`${entry.title}, ${range}`}
      onKeyDown={(event) => {
        if (onOpen && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen();
        }
      }}
      onClick={!draggable ? onOpen : undefined}
      onPointerDown={begin("move")}
      onPointerMove={track}
      onPointerUp={finish}
      onPointerCancel={() => setDrag(null)}
      className={cn(
        // Opaque, tinted with the module colour, so the hour lines stay behind the block.
        "absolute z-10 select-none overflow-hidden rounded-md border border-l-4 border-l-primary bg-[color-mix(in_oklab,var(--primary)_10%,var(--card))] text-left shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        draggable
          ? "cursor-grab touch-none active:cursor-grabbing"
          : onOpen && "cursor-pointer",
        drag && preview && "z-20 cursor-grabbing shadow-lg ring-2 ring-primary",
        entry.hidden && !withdrawn && "border-dashed bg-muted opacity-70",
        withdrawn && "bg-muted opacity-60",
      )}
      style={{
        top: top + (shown.start - block.start) * PX_PER_MINUTE,
        height: heightMinutes * PX_PER_MINUTE - 2,
        left: `calc(${(lane / columns) * 100}% + 1px)`,
        width: `calc(${100 / columns}% - 2px)`,
      }}
    >
      <div className="space-y-1 px-2.5 py-1.5 pr-7">
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-lg leading-snug">
          <span className="font-bold tabular-nums text-primary">{range}</span>
          <span
            className={cn(
              "min-w-0 break-words font-bold",
              withdrawn && "text-muted-foreground line-through",
            )}
          >
            {entry.title}
          </span>
          {withdrawn ? (
            <Badge variant="destructive-outline" className="self-center text-sm">
              отпада
            </Badge>
          ) : entry.mark === "new" ? (
            <Badge variant="success" className="self-center text-sm">
              ново
            </Badge>
          ) : entry.mark === "changed" ? (
            <Badge variant="warning" className="self-center text-sm">
              променено
            </Badge>
          ) : null}
        </p>
        {entry.locationName ? (
          <p className="flex items-center gap-1.5 truncate text-base text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {entry.locationName}
          </p>
        ) : null}
        {heightMinutes >= 50 ? (
          <div className="flex flex-wrap gap-1">
            {entry.audiences.length === 0 ? (
              <Badge variant="outline" className="text-sm">
                Всички
              </Badge>
            ) : (
              entry.audiences.map((a) => (
                <Badge key={a} variant="outline" className="text-sm">
                  {SCHEDULE_AUDIENCE_LABELS[a]}
                </Badge>
              ))
            )}
          </div>
        ) : null}
        {detail !== undefined ? (
          detail && heightMinutes >= 75 ? (
            <p className="truncate text-base text-muted-foreground">{detail}</p>
          ) : null
        ) : entry.owners && entry.owners.length > 0 && heightMinutes >= 75 ? (
          <p className="truncate text-base text-muted-foreground">
            {entry.owners.map(ownerName).join(", ")}
          </p>
        ) : null}
        {(overlaps ?? entry.owners?.some((o) => o.overlapsWith.length > 0)) ? (
          <TriangleAlert
            className="absolute right-2 top-2 size-4 text-warning"
            aria-label="Застъпване на отговорник"
          />
        ) : null}
      </div>
      {draggable && shown.end !== null ? (
        <div
          aria-hidden
          onPointerDown={begin("resize")}
          onPointerMove={(event) => {
            event.stopPropagation();
            track(event);
          }}
          onPointerUp={(event) => {
            event.stopPropagation();
            finish(event);
          }}
          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize bg-primary/30"
        />
      ) : null}
    </div>
  );
}

/**
 * One day on a vertical time axis (desktop). Entries are blocks placed by time,
 * overlapping ones side by side; drag a block to move it, its bottom edge to
 * resize (5 minute steps). Entries without a time sit in a strip on top.
 * Without `onOpen` the blocks are read-only; `detail` replaces the Owners line.
 */
export function DayTimeline({
  day,
  eventId,
  canEdit,
  locked,
  onOpen,
  detail,
  overlaps,
}: {
  day: ScheduleDayView;
  eventId: string;
  canEdit: boolean;
  locked: boolean;
  onOpen?: (entry: ScheduleEntryView) => void;
  detail?: (entry: ScheduleEntryView) => string | null;
  overlaps?: (entry: ScheduleEntryView) => boolean;
}) {
  const move = useMoveEntry(eventId);
  const [overrides, setOverrides] = useState<Record<string, Span>>({});
  const canMove = canEdit && !locked;

  const { untimed, timed, lanes, from, to } = useMemo(() => {
    const untimed = day.entries.filter((e) => !e.startTime);
    const timed = day.entries.filter((e) => e.startTime);
    const blocks: Record<string, TimelineBlock> = {};
    for (const e of timed) {
      blocks[e.id] = {
        id: e.id,
        start: toMinutes(e.startTime!),
        end: e.endTime ? toMinutes(e.endTime) : null,
      };
    }
    const list = Object.values(blocks);
    const { from, to } = axisRange(list);
    return {
      untimed,
      timed: timed.map((e) => ({ entry: e, block: blocks[e.id] })),
      lanes: layoutLanes(list),
      from,
      to,
    };
  }, [day.entries]);

  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const height = (to - from) * 60 * PX_PER_MINUTE;

  function commit(entry: ScheduleEntryView, span: Span) {
    setOverrides((prev) => ({ ...prev, [entry.id]: span }));
    move.mutate(
      {
        entryId: entry.id,
        expectedUpdatedAt: entry.updatedAt,
        to: {
          date: entry.date,
          startTime: toClock(span.start),
          endTime: span.end === null ? null : toClock(span.end),
        },
      },
      {
        onSettled: () =>
          setOverrides((prev) => {
            const { [entry.id]: _gone, ...rest } = prev;
            return rest;
          }),
      },
    );
  }

  return (
    <div className="space-y-2">
      {locked ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Lock className="size-4" aria-hidden />
          Графикът е заключен: записите не могат да се местят.
        </p>
      ) : null}

      {untimed.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed bg-muted/30 p-2">
          <span className="text-xs font-medium text-muted-foreground">Без час</span>
          {untimed.map((entry) => (
            <button
              key={entry.id}
              type="button"
              disabled={!onOpen}
              onClick={() => onOpen?.(entry)}
              className={cn(
                "max-w-full break-words rounded-md border bg-card px-2.5 py-1.5 text-left text-sm font-medium",
                entry.hidden && !entry.withdrawnAt && "border-dashed opacity-60",
                entry.withdrawnAt && "text-muted-foreground line-through opacity-60",
              )}
            >
              {entry.title}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex">
        <div
          className="relative w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground"
          style={{ height }}
          aria-hidden
        >
          {hours.map((h) => (
            <span
              key={h}
              className="absolute right-2 -translate-y-1/2 first:translate-y-0"
              style={{ top: (h - from) * 60 * PX_PER_MINUTE }}
            >
              {String(h).padStart(2, "0")}:00
            </span>
          ))}
        </div>
        <div
          className="relative min-w-0 flex-1 rounded-md border bg-card"
          style={{ height }}
        >
          {hours.map((h) => (
            <div
              key={h}
              className="absolute inset-x-0 border-t border-border/60"
              style={{ top: (h - from) * 60 * PX_PER_MINUTE }}
              aria-hidden
            />
          ))}
          {timed.map(({ entry, block }) => {
            const place = lanes.get(entry.id) ?? { lane: 0, columns: 1 };
            return (
              <TimelineEntry
                key={entry.id}
                entry={entry}
                block={block}
                lane={place.lane}
                columns={place.columns}
                top={(block.start - from * 60) * PX_PER_MINUTE}
                canMove={canMove}
                override={overrides[entry.id]}
                detail={detail?.(entry)}
                overlaps={overlaps?.(entry)}
                onOpen={onOpen ? () => onOpen(entry) : undefined}
                onCommit={(span) => commit(entry, span)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
