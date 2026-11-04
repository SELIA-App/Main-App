/**
 * Pure layout maths for the Schedule's day timeline: minutes since midnight,
 * snapping, and the side-by-side columns of overlapping entries. The columns
 * come from `internal/schedule/lanes.go` of the old app; their order then
 * follows the entries' Locations.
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
  /** The entry's Location, if any: consecutive blocks at one place line up. */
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

/** Same-place entries at most this far apart are lined up in one column. */
export const PLACE_LINK_MINUTES = 60;

/** Above this many column orders to try, the groups are tried one at a time. */
const MAX_ORDERS = 5000;

/**
 * Puts overlapping blocks side by side. Blocks that overlap nothing get the
 * full width; a group of overlapping ones is split into as many columns as the
 * group needs, and no empty column is left between two blocks. The order of a
 * group's columns is then chosen for the whole day at once, see
 * `orderColumnsByPlace`.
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
  const groups: TimelineBlock[][] = [];
  const flush = (cluster: TimelineBlock[]) => {
    groups.push(cluster);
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

  return orderColumnsByPlace(sorted, groups, out);
}

/** Every order of `n` columns, the unchanged one first. */
function columnOrders(n: number): number[][] {
  if (n <= 1) return [[0]];
  const result: number[][] = [];
  const walk = (prefix: number[], rest: number[]) => {
    if (rest.length === 0) result.push(prefix);
    rest.forEach((c, i) =>
      walk([...prefix, c], [...rest.slice(0, i), ...rest.slice(i + 1)]),
    );
  };
  walk([], Array.from({ length: n }, (_, i) => i));
  return result;
}

/**
 * Third pass: reorders the columns of each group so that consecutive entries
 * at one place sit one under the other. Each block is linked to the nearest
 * earlier block at its place that ends at most `PLACE_LINK_MINUTES` before it
 * starts. A link counts when both blocks are in the same column, or when one
 * is full width and the other in the leftmost column; a closer link weighs
 * more. The order with the most weight wins, so an earlier group may move for
 * a later one; on a tie the columns stay in time order.
 */
function orderColumnsByPlace(
  sorted: TimelineBlock[],
  groups: TimelineBlock[][],
  placed: Map<string, Placement>,
): Map<string, Placement> {
  const groupOf = new Map<string, number>();
  groups.forEach((group, g) => group.forEach((b) => groupOf.set(b.id, g)));

  type Link = { from: TimelineBlock; to: TimelineBlock; weight: number };
  const links: Link[] = [];
  for (const to of sorted) {
    if (!to.place) continue;
    let from: TimelineBlock | undefined;
    for (const b of sorted) {
      if (b.place !== to.place || groupOf.get(b.id) === groupOf.get(to.id)) continue;
      const gap = to.start - drawEnd(b);
      if (gap < 0 || gap > PLACE_LINK_MINUTES) continue;
      if (!from || drawEnd(b) > drawEnd(from)) from = b;
    }
    if (!from) continue;
    const gap = to.start - drawEnd(from);
    const full = (b: TimelineBlock) => placed.get(b.id)!.columns === 1;
    if (full(from) && full(to)) continue;
    links.push({ from, to, weight: 1 + (PLACE_LINK_MINUTES - gap) / (PLACE_LINK_MINUTES + 1) });
  }
  if (links.length === 0) return placed;

  // Only groups with columns and a link can change.
  const free = [
    ...new Set(
      links
        .flatMap((l) => [l.from, l.to])
        .map((b) => groupOf.get(b.id)!)
        .filter((g) => placed.get(groups[g][0].id)!.columns > 1),
    ),
  ];
  const orders = free.map((g) => columnOrders(placed.get(groups[g][0].id)!.columns));
  const choice = new Map<number, number[]>();
  const laneOf = (b: TimelineBlock) => {
    const { lane } = placed.get(b.id)!;
    return choice.get(groupOf.get(b.id)!)?.[lane] ?? lane;
  };
  const score = () =>
    links.reduce((sum, { from, to, weight }) => {
      const [a, b] = [placed.get(from.id)!, placed.get(to.id)!];
      const lined =
        a.columns === 1
          ? laneOf(to) === 0
          : b.columns === 1
            ? laneOf(from) === 0
            : laneOf(from) === laneOf(to);
      return lined ? sum + weight : sum;
    }, 0);

  const better = (a: number, b: number) => a > b + 1e-9;
  let best = score();
  let bestChoice = new Map(choice);
  if (orders.reduce((n, o) => n * o.length, 1) <= MAX_ORDERS) {
    const tryFrom = (k: number) => {
      if (k === free.length) {
        const value = score();
        if (better(value, best)) {
          best = value;
          bestChoice = new Map(choice);
        }
        return;
      }
      for (const order of orders[k]) {
        choice.set(free[k], order);
        tryFrom(k + 1);
      }
      choice.delete(free[k]);
    };
    tryFrom(0);
  } else {
    // Too many to try them all: improve one group at a time until nothing helps.
    for (let changed = true; changed; ) {
      changed = false;
      free.forEach((g, k) => {
        for (const order of orders[k]) {
          choice.set(g, order);
          const value = score();
          if (better(value, best)) {
            best = value;
            bestChoice = new Map(choice);
            changed = true;
          }
        }
        const kept = bestChoice.get(g);
        if (kept) choice.set(g, kept);
        else choice.delete(g);
      });
    }
  }

  const out = new Map<string, Placement>();
  for (const [id, placement] of placed) {
    const order = bestChoice.get(groupOf.get(id)!);
    out.set(id, order ? { ...placement, lane: order[placement.lane] } : placement);
  }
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
