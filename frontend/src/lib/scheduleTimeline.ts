/**
 * Pure layout maths for the Schedule's day timeline: minutes since midnight,
 * snapping, and the side-by-side columns of overlapping entries. Mirrors
 * `internal/schedule/lanes.go` of the old app, so the same day always lays out
 * the same way.
 */

/** Pixels per minute on the vertical axis (72 px an hour). */
export const PX_PER_MINUTE = 1.2;
/** A block takes at least this much room, so its title stays readable. */
export const MIN_BLOCK_MINUTES = 36;
/** Drags snap to this many minutes. */
export const SNAP_MINUTES = 5;
/** What an entry with a start but no end is drawn as. */
export const DEFAULT_BLOCK_MINUTES = 30;

const LAST_MINUTE = 24 * 60 - 1;

/** `"09:30"` to 570. */
export function toMinutes(clock: string): number {
  const [h, m] = clock.split(":");
  return Number(h) * 60 + Number(m);
}

/** 570 to `"09:30"`. */
export function toClock(minutes: number): string {
  const m = Math.max(0, Math.min(LAST_MINUTE, Math.round(minutes)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function snap(minutes: number, step = SNAP_MINUTES): number {
  return Math.round(minutes / step) * step;
}

export interface TimelineBlock {
  id: string;
  /** Minutes since midnight. */
  start: number;
  /** Null when the entry has no end time. */
  end: number | null;
}

/** The extent a block is drawn with (at least `MIN_BLOCK_MINUTES` long). */
export function drawEnd(block: TimelineBlock): number {
  const end = block.end ?? block.start + DEFAULT_BLOCK_MINUTES;
  return Math.max(end, block.start + MIN_BLOCK_MINUTES);
}

export interface Placement {
  lane: number;
  columns: number;
}

/**
 * Puts overlapping blocks side by side. Blocks that overlap nothing get the
 * full width; a group of overlapping ones is split into as many columns as the
 * group needs, and no empty column is left between two blocks.
 */
export function layoutLanes(blocks: TimelineBlock[]): Map<string, Placement> {
  const out = new Map<string, Placement>();
  const sorted = [...blocks].sort(
    (a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  // First pass: greedy first-free column.
  const occupied: { s: number; e: number }[][] = [];
  const lanes = new Map<string, number>();
  for (const block of sorted) {
    const s = block.start;
    const e = drawEnd(block);
    let lane = 0;
    for (;;) {
      if (lane === occupied.length) occupied.push([]);
      if (occupied[lane].every((v) => !(s < v.e && v.s < e))) break;
      lane++;
    }
    occupied[lane].push({ s, e });
    lanes.set(block.id, lane);
  }

  // Second pass: within a run of connected blocks, pack the used columns.
  const flush = (cluster: TimelineBlock[]) => {
    const used = [...new Set(cluster.map((b) => lanes.get(b.id)!))].sort(
      (a, b) => a - b,
    );
    for (const b of cluster) {
      out.set(b.id, {
        lane: used.indexOf(lanes.get(b.id)!),
        columns: used.length,
      });
    }
  };
  let cluster: TimelineBlock[] = [];
  let clusterEnd = -1;
  for (const block of sorted) {
    if (cluster.length > 0 && block.start >= clusterEnd) {
      flush(cluster);
      cluster = [];
      clusterEnd = -1;
    }
    cluster.push(block);
    clusterEnd = Math.max(clusterEnd, drawEnd(block));
  }
  if (cluster.length > 0) flush(cluster);
  return out;
}

/** The hours the axis shows: 08–20 at least, wider when entries fall outside. */
export function axisRange(blocks: TimelineBlock[]): { from: number; to: number } {
  let from = 8;
  let to = 20;
  for (const b of blocks) {
    from = Math.min(from, Math.floor(b.start / 60));
    to = Math.max(to, Math.ceil(drawEnd(b) / 60));
  }
  return { from: Math.max(0, from), to: Math.min(24, to) };
}

/** Move a block by a pixel delta: keeps its length, stays inside the day. */
export function movedBy(
  block: TimelineBlock,
  deltaPx: number,
): { start: number; end: number | null } {
  const length = block.end === null ? null : block.end - block.start;
  const start = Math.max(
    0,
    Math.min(LAST_MINUTE - (length ?? 0), snap(block.start + deltaPx / PX_PER_MINUTE)),
  );
  return { start, end: length === null ? null : start + length };
}

/**
 * Drag the bottom edge: the start stays, the end follows (at least one snap
 * step after the start, at most 23:59).
 */
export function resizedBy(
  block: TimelineBlock,
  deltaPx: number,
): { start: number; end: number } {
  const base = block.end ?? block.start + DEFAULT_BLOCK_MINUTES;
  const end = Math.max(
    block.start + SNAP_MINUTES,
    Math.min(LAST_MINUTE, snap(base + deltaPx / PX_PER_MINUTE)),
  );
  return { start: block.start, end };
}
