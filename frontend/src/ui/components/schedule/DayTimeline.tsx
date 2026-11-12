import { useMemo, useState } from "react";
import { Lock, MapPin, TriangleAlert } from "lucide-react";
import { useMoveEntry } from "@/application/schedule";
import type { ScheduleDayView, ScheduleEntryView } from "@/core/entities";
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
import { AudienceBadges, OwnerBadge } from "@/ui/components/AudienceBadge";
import { Badge } from "@/ui/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/ui/tooltip";

/** Pointer travel below this many pixels is a click, not a drag. */
const DRAG_THRESHOLD_PX = 4;

type Span = { start: number; end: number | null };

type Drag = { mode: "move" | "resize"; startY: number; deltaY: number };

function EntryMark({ entry, className }: { entry: ScheduleEntryView; className?: string }) {
  if (entry.withdrawnAt) {
    return (
      <Badge variant="destructive-outline" className={className}>
        отпада
      </Badge>
    );
  }
  if (entry.mark === "new") {
    return (
      <Badge variant="success" className={className}>
        ново
      </Badge>
    );
  }
  if (entry.mark === "changed") {
    return (
      <Badge variant="warning" className={className}>
        променено
      </Badge>
    );
  }
  return null;
}

/** Everything an entry carries, for the hover card over a (possibly cut-off) block. */
function EntryDetails({
  entry,
  range,
  detail,
}: {
  entry: ScheduleEntryView;
  range: string;
  detail: string | null | undefined;
}) {
  return (
    <div className="space-y-1.5 text-left text-sm">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="font-semibold tabular-nums">{range}</span>
        <span className={cn("font-semibold", entry.withdrawnAt && "line-through")}>
          {entry.title}
        </span>
        <EntryMark entry={entry} className="self-center text-xs" />
        {entry.hidden && !entry.withdrawnAt ? (
          <Badge variant="outline" className="self-center text-xs">
            скрит
          </Badge>
        ) : null}
      </p>
      {entry.locationName ? (
        <p className="flex items-center gap-1.5">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          {entry.locationName}
        </p>
      ) : null}
      {entry.audiences.length > 0 || entry.owners?.length ? (
        <div className="flex flex-wrap gap-1">
          <AudienceBadges audiences={entry.audiences} className="text-xs" />
        </div>
      ) : null}
      {entry.owners?.length ? (
        // The task goes beside the chip and wraps; inside the chip it would not.
        <ul className="space-y-1">
          {entry.owners.map((owner) => (
            <li
              key={owner.subject}
              className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 break-words"
            >
              <OwnerBadge name={ownerName(owner)} className="text-xs" />
              {owner.task ? <span className="min-w-0">{owner.task}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {detail ? <p>{detail}</p> : null}
      {entry.description ? (
        <p className="whitespace-pre-line opacity-90">{entry.description}</p>
      ) : null}
      {entry.links.length > 0 ? (
        <ul className="space-y-0.5 opacity-90">
          {entry.links.map((link) => (
            <li key={link} className="break-all">
              {link}
            </li>
          ))}
        </ul>
      ) : null}
      {entry.notes ? (
        <p className="whitespace-pre-line opacity-75">Бележки: {entry.notes}</p>
      ) : null}
    </div>
  );
}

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
  const [hovered, setHovered] = useState(false);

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
  const overlapping =
    overlaps ?? entry.owners?.some((o) => o.overlapsWith.length > 0) ?? false;
  const range = shown.end
    ? `${toClock(shown.start)}–${toClock(shown.end)}`
    : toClock(shown.start);

  return (
    <Tooltip open={hovered && !drag} onOpenChange={setHovered} delayDuration={400}>
      <TooltipTrigger asChild>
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
            overlapping &&
              !withdrawn &&
              "border-warning border-l-warning bg-[color-mix(in_oklab,var(--warning)_18%,var(--card))]",
            // A hidden entry is faded, unless it overlaps: then it keeps the
            // warning colours at full strength, only dashed.
            entry.hidden && !withdrawn && "border-dashed",
            entry.hidden && !withdrawn && !overlapping && "bg-muted opacity-70",
            withdrawn && "bg-muted opacity-60",
          )}
          style={{
            top: top + (shown.start - block.start) * PX_PER_MINUTE,
            height: heightMinutes * PX_PER_MINUTE - 2,
            left: `calc(${(lane / columns) * 100}% + 1px)`,
            width: `calc(${100 / columns}% - 2px)`,
          }}
        >
          <div className="space-y-0.5 px-2 py-1 pr-6">
            <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm leading-snug">
              <span className="font-bold tabular-nums text-primary">{range}</span>
              <span
                className={cn(
                  "min-w-0 break-words font-bold",
                  withdrawn && "text-muted-foreground line-through",
                )}
              >
                {entry.title}
              </span>
              <EntryMark entry={entry} className="self-center text-xs" />
            </p>
            {entry.locationName ? (
              <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                {entry.locationName}
              </p>
            ) : null}
            {heightMinutes >= 50 ? (
              <div className="flex flex-wrap gap-1">
                <AudienceBadges audiences={entry.audiences} className="text-xs" />
                {detail === undefined
                  ? entry.owners?.map((owner) => (
                      <OwnerBadge key={owner.subject} name={ownerName(owner)} className="text-xs" />
                    ))
                  : null}
              </div>
            ) : null}
            {detail && heightMinutes >= 75 ? (
              <p className="truncate text-xs text-muted-foreground">{detail}</p>
            ) : null}
            {overlapping ? (
              <TriangleAlert
                className="absolute right-1.5 top-1.5 size-4 text-warning"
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
      </TooltipTrigger>
      {/* Card colours, not the inverted tooltip ones, so the Audience chips stay legible. */}
      <TooltipContent
        side="right"
        align="start"
        className="max-w-sm border bg-popover text-popover-foreground shadow-md"
        arrowClassName="bg-popover fill-popover"
      >
        <EntryDetails entry={entry} range={range} detail={detail} />
      </TooltipContent>
    </Tooltip>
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
        place: e.locationId ?? e.locationName,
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
      {canEdit && locked ? (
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
