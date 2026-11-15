import assert from "node:assert/strict";
import test from "node:test";
import {
  axisRange,
  layoutLanes,
  movedBy,
  resizedBy,
  snap,
  toClock,
  toMinutes,
} from "../src/lib/scheduleTimeline.ts";

const block = (id, start, end) => ({
  id,
  start: toMinutes(start),
  end: end ? toMinutes(end) : null,
});

test("converts between clock strings and minutes", () => {
  assert.equal(toMinutes("09:30"), 570);
  assert.equal(toClock(570), "09:30");
  assert.equal(toClock(-5), "00:00");
  assert.equal(toClock(99999), "23:59");
});

test("a lone block gets the full width", () => {
  const lanes = layoutLanes([block("a", "09:00", "10:00")]);
  assert.deepEqual(lanes.get("a"), { lane: 0, columns: 1 });
});

test("overlapping blocks share columns, later ones start a new group", () => {
  const lanes = layoutLanes([
    block("a", "09:00", "11:00"),
    block("b", "10:00", "11:00"),
    block("c", "11:00", "12:00"),
  ]);
  assert.deepEqual(lanes.get("a"), { lane: 0, columns: 2 });
  assert.deepEqual(lanes.get("b"), { lane: 1, columns: 2 });
  assert.deepEqual(lanes.get("c"), { lane: 0, columns: 1 });
});

test("a short block counts as at least 15 minutes for overlap", () => {
  const overlapping = layoutLanes([
    block("a", "09:00", "09:05"),
    block("b", "09:10", "10:00"),
  ]);
  assert.equal(overlapping.get("a").columns, 2);

  const after = layoutLanes([
    block("a", "09:00", "09:05"),
    block("b", "09:15", "10:00"),
  ]);
  assert.equal(after.get("a").columns, 1);
});

test("the layout does not depend on input order", () => {
  const blocks = [block("b", "10:00", "11:00"), block("a", "10:00", "11:00")];
  assert.deepEqual(layoutLanes(blocks), layoutLanes([...blocks].reverse()));
});

test("consecutive blocks at one place keep one column", () => {
  const at = (id, start, end, place) => ({ ...block(id, start, end), place });
  const lanes = layoutLanes([
    at("a1", "09:00", "09:55", "A"),
    at("b1", "09:00", "09:55", "B"),
    at("a2", "10:00", "13:00", "A"),
    at("b2", "10:00", "13:00", "B"),
  ]);
  assert.equal(lanes.get("a1").lane, 0);
  assert.equal(lanes.get("a2").lane, 0);
  assert.equal(lanes.get("b1").lane, 1);
  assert.equal(lanes.get("b2").lane, 1);
  // Ids sorted the other way round do not swap the columns.
  const swapped = layoutLanes([
    at("z", "09:00", "09:55", "A"),
    at("y", "09:00", "09:55", "B"),
    at("b", "10:00", "13:00", "A"),
    at("a", "10:00", "13:00", "B"),
  ]);
  assert.equal(swapped.get("b").lane, swapped.get("z").lane);
  assert.equal(swapped.get("a").lane, swapped.get("y").lane);
  // Alone, a block at a place still gets the full width.
  const alone = layoutLanes([
    at("a1", "09:00", "09:55", "A"),
    at("b1", "09:00", "09:55", "B"),
    at("b2", "10:00", "11:00", "B"),
  ]);
  assert.deepEqual(alone.get("b2"), { lane: 0, columns: 1 });
});

test("the first place takes the left column", () => {
  const at = (id, start, end, place) => ({ ...block(id, start, end), place });
  const lanes = layoutLanes([
    at("1", "13:30", "14:30", "A"),
    at("2", "14:30", "15:30", "B"),
    at("3", "14:45", "15:45", "A"),
    at("4", "16:00", "17:00", "A"),
  ]);
  assert.deepEqual(lanes.get("1"), { lane: 0, columns: 1 });
  assert.deepEqual(lanes.get("2"), { lane: 1, columns: 2 });
  assert.deepEqual(lanes.get("3"), { lane: 0, columns: 2 });
  assert.deepEqual(lanes.get("4"), { lane: 0, columns: 1 });
});

test("lining up places adds no column to a group", () => {
  const at = (id, start, end, place) => ({ ...block(id, start, end), place });
  const lanes = layoutLanes([
    at("a", "09:00", "10:00", "A"),
    at("b", "09:00", "10:00", "B"),
    at("e", "11:00", "13:00", "E"),
    at("c", "11:00", "12:00", "C"),
    at("d", "12:00", "13:00", "D"),
  ]);
  assert.equal(lanes.get("e").columns, 2);
  assert.equal(lanes.get("d").lane, lanes.get("c").lane);
});

test("a group follows the columns of the group just before it", () => {
  const at = (id, start, end, place) => ({ ...block(id, start, end), place });
  const lanes = layoutLanes([
    at("a1", "09:00", "10:00", "A"),
    at("b1", "09:00", "10:00", "B"),
    at("c", "11:00", "12:00", "C"),
    at("b2", "11:00", "12:00", "B"),
  ]);
  assert.equal(lanes.get("c").lane, 0);
  assert.equal(lanes.get("b2").lane, 1);
});

test("a place keeps its column, even after a long gap", () => {
  const at = (id, start, end, place) => ({ ...block(id, start, end), place });
  const lanes = layoutLanes([
    at("0", "11:00", "12:00", "B"),
    at("1", "13:30", "14:30", "A"),
    at("2", "14:30", "15:30", "B"),
    at("3", "14:45", "15:45", "A"),
    at("4", "16:00", "17:00", "A"),
  ]);
  // B came first and took the left column; A, which meets B, the right one.
  assert.deepEqual(lanes.get("0"), { lane: 0, columns: 1 });
  assert.deepEqual(lanes.get("2"), { lane: 0, columns: 2 });
  assert.deepEqual(lanes.get("3"), { lane: 1, columns: 2 });
});

test("a block without a place is pushed out of a place's column", () => {
  const at = (id, start, end, place) => ({ ...block(id, start, end), place });
  const lanes = layoutLanes([
    at("a", "09:00", "12:00", "A"),
    at("b", "09:00", "10:00", "B"),
    at("free", "10:00", "11:00", null),
    at("b2", "10:30", "11:30", "B"),
  ]);
  assert.equal(lanes.get("b2").lane, lanes.get("b").lane);
  assert.notEqual(lanes.get("free").lane, lanes.get("b").lane);
});

const DAY = [
  ["program", "10:00", "10:20", null],
  ["withdrawn", "10:00", "18:00", "hotels"],
  ["sofia", "10:30", "11:30", "parking"],
  ["plovdiv", "11:00", "12:00", "bus-station"],
  ["arrival", "13:00", "17:20", "alfa"],
  ["slot1", "13:30", "14:30", "hall"],
  ["arrival2", "14:00", "17:00", "beta"],
  ["bus2", "14:30", "15:30", "bus-station"],
  ["slot2", "14:45", "15:45", "hall"],
  ["slot3", "16:00", "17:00", "hall"],
  ["opening", "17:30", "18:30", "alfa"],
  ["late-reg", "18:30", "19:00", "alfa"],
  ["check", "18:30", "22:00", "lobby"],
  ["skip", "18:45", "19:15", null],
  ["dinner", "19:00", "20:00", "hotels"],
  ["program2", "20:00", "20:30", null],
  ["stage1", "20:30", "21:30", "hotels"],
  ["jury-ops", "20:30", "21:20", "tavern"],
  ["lodging", "21:30", "23:00", "villa"],
  ["ops", "22:00", "22:30", "lobby"],
  ["security-beta", "22:30", "23:59", "beta"],
  ["security-alfa", "22:30", "23:59", "alfa"],
  ["results", "22:30", "23:00", null],
  ["tva", "22:30", "23:59", "alfa"],
].map(([id, start, end, place]) => ({ ...block(id, start, end), place }));

test("a whole day: entries at one place line up", () => {
  const lanes = layoutLanes(DAY);
  const lane = (id) => lanes.get(id).lane;
  assert.equal(lane("slot2"), lane("slot1"));
  assert.equal(lane("slot3"), lane("slot1"));
  assert.equal(lane("plovdiv"), lane("bus2"));
  assert.equal(lane("opening"), lane("arrival"));
  assert.equal(lane("late-reg"), lane("opening"));
  // One of the late Алфа entries goes under the earlier ones, the other next to it.
  assert.ok([lane("security-alfa"), lane("tva")].includes(lane("late-reg")));
  assert.equal(Math.abs(lane("security-alfa") - lane("tva")), 1);
  assert.equal(lane("security-beta"), lane("arrival2"));
  assert.equal(lane("dinner"), lane("withdrawn"));
  assert.equal(lanes.get("slot1").columns, 5);
});

test("the axis covers 08-20 and grows to fit", () => {
  assert.deepEqual(axisRange([]), { from: 8, to: 20 });
  assert.deepEqual(
    axisRange([block("a", "06:10", "07:00"), block("b", "21:00", "22:30")]),
    { from: 6, to: 23 },
  );
});

test("snaps to five minutes", () => {
  assert.equal(snap(62), 60);
  assert.equal(snap(63), 65);
});

test("moving keeps the length, resizing keeps the start", () => {
  const b = block("a", "09:00", "10:00");
  // 100 px at 2 px/min is 50 minutes.
  assert.deepEqual(movedBy(b, 100), {
    start: toMinutes("09:50"),
    end: toMinutes("10:50"),
  });
  assert.deepEqual(movedBy(b, -100000), { start: 0, end: 60 });
  assert.deepEqual(resizedBy(b, 100), {
    start: toMinutes("09:00"),
    end: toMinutes("10:50"),
  });
  assert.equal(resizedBy(b, -100000).end, toMinutes("09:05"));
});

test("a block without an end moves without gaining one", () => {
  assert.equal(movedBy(block("a", "09:00"), 12).end, null);
});
