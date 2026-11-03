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
