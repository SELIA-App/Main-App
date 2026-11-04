/**
 * Pure layout maths for the Schedule's day timeline: minutes since midnight,
 * snapping, and the side-by-side columns of overlapping entries. The columns
 * come from `internal/schedule/lanes.go` of the old app; which entry takes
 * which column then follows the column each Location keeps for the day.
 */

/** Pixels per minute on the vertical axis (120 px an hour). */
export const PX_PER_MINUTE = 2;
/** A block takes at least this much room, so its title stays readable. */
export const MIN_BLOCK_MINUTES = 15;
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
  /** The entry's Location, if any: each place keeps to a column of its own. */
  place?: string | null;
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
 * group needs, and no empty column is left between two blocks. Which block
 * takes which column follows the places' columns, see `placeColumns`.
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

  return followPlaceColumns(sorted, out);
}

const overlap = (a: TimelineBlock, b: TimelineBlock): boolean =>
  a.start < drawEnd(b) && b.start < drawEnd(a);

/**
 * Gives each place (Location) a column of its own for the whole day: in order
 * of their first entry, each place takes the column where the places already
 * in it overlap its entries the fewest minutes (the leftmost on a tie).
 */
function placeColumns(sorted: TimelineBlock[], width: number): Map<string, number> {
  const blocksAt = new Map<string, TimelineBlock[]>();
  for (const b of sorted) {
    if (b.place) blocksAt.set(b.place, [...(blocksAt.get(b.place) ?? []), b]);
  }
  const overlapMinutes = (a: TimelineBlock, b: TimelineBlock) =>
    Math.max(0, Math.min(drawEnd(a), drawEnd(b)) - Math.max(a.start, b.start));
  const home = new Map<string, number>();
  for (const [place, mine] of blocksAt) {
    let best = 0;
    let bestClash = Infinity;
    for (let column = 0; column < width; column++) {
      let clash = 0;
      for (const [other, c] of home) {
        if (c !== column) continue;
        for (const a of mine) for (const b of blocksAt.get(other)!) clash += overlapMinutes(a, b);
      }
      if (clash < bestClash) {
        best = column;
        bestClash = clash;
      }
    }
    home.set(place, best);
  }
  return home;
}

/**
 * Third pass: lays each group out again in time order, so that every place
 * keeps to its column (`placeColumns`). A block takes its place's column; a
 * block of another place (or of none) there is pushed to a free column when
 * one fits it. Otherwise, and for a second entry of the same place at the same
 * time, the block takes the nearest free column, so the two sit side by side.
 * A block without a place takes the leftmost free column.
 */
function followPlaceColumns(
  sorted: TimelineBlock[],
  placed: Map<string, Placement>,
): Map<string, Placement> {
  const width = Math.max(1, ...[...placed.values()].map((p) => p.columns));
  if (width < 2) return placed;
  const home = placeColumns(sorted, width);
  const homeOf = (b: TimelineBlock) => (b.place ? home.get(b.place) : undefined);

  const out = new Map(placed);
  let group: TimelineBlock[] = [];
  const layOut = () => {
    const k = placed.get(group[0].id)!.columns;
    if (k < 2) return;
    const columns: TimelineBlock[][] = Array.from({ length: k }, () => []);
    const lane = new Map<string, number>();
    const inTheWay = (c: number, b: TimelineBlock) => columns[c].filter((o) => overlap(o, b));
    const fits = (c: number, b: TimelineBlock, ignore: TimelineBlock[] = []) =>
      inTheWay(c, b).every((o) => ignore.includes(o));
    const put = (c: number, b: TimelineBlock) => {
      columns[c].push(b);
      lane.set(b.id, c);
    };
    /** Columns from the nearest to `wanted` outwards, the left one first on a tie. */
    const byDistance = (wanted: number) =>
      Array.from({ length: k }, (_, c) => c).sort(
        (x, y) => Math.abs(x - wanted) - Math.abs(y - wanted) || x - y,
      );
    for (const b of group) {
      const own = homeOf(b);
      if (own === undefined || own >= k) {
        put(byDistance(0).find((c) => fits(c, b))!, b);
        continue;
      }
      let done = false;
      for (const c of byDistance(own)) {
        if (fits(c, b)) {
          put(c, b);
          done = true;
          break;
        }
        // Push aside the blocks in the way when none of them belongs here.
        const others = inTheWay(c, b);
        if (others.some((o) => homeOf(o) === c)) continue;
        columns[c] = columns[c].filter((o) => !others.includes(o));
        const moves: [number, TimelineBlock][] = [];
        const ok = others.every((o) => {
          const to = byDistance(homeOf(o) ?? 0).find(
            (t) => t !== c && fits(t, o) && moves.every(([m, x]) => m !== t || !overlap(x, o)),
          );
          if (to === undefined) return false;
          moves.push([to, o]);
          return true;
        });
        if (!ok) {
          columns[c].push(...others);
          continue;
        }
        for (const [to, o] of moves) put(to, o);
        put(c, b);
        done = true;
        break;
      }
      if (!done) put(byDistance(own).find((c) => fits(c, b))!, b);
    }
    for (const b of group) out.set(b.id, { lane: lane.get(b.id)!, columns: k });
  };
  let groupEnd = -1;
  for (const b of sorted) {
    if (group.length > 0 && b.start >= groupEnd) {
      layOut();
      group = [];
    }
    group.push(b);
    groupEnd = Math.max(groupEnd, drawEnd(b));
  }
  if (group.length > 0) layOut();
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
