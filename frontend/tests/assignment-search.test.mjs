import assert from "node:assert/strict";
import test from "node:test";
import {
  inOtherCoach,
  patchAssignmentSearch,
  validateAssignmentSearch,
} from "../src/ui/lib/assignmentSearch.ts";

test("the URL keeps only what is not at its default", () => {
  assert.deepEqual(validateAssignmentSearch({}), {
    search: undefined,
    busId: undefined,
    withoutCoach: undefined,
    groupBy: undefined,
    mixedBuses: undefined,
    sortBy: undefined,
    sortDesc: undefined,
  });
  const search = patchAssignmentSearch(
    {},
    { groupBy: "routeChoice", search: "", withoutCoach: false, mixedBuses: true },
  );
  assert.equal(search.groupBy, undefined);
  assert.equal(search.search, undefined);
  assert.equal(search.withoutCoach, undefined);
  assert.equal(search.mixedBuses, true);
  assert.equal(patchAssignmentSearch({}, { groupBy: "school" }).groupBy, "school");
  assert.equal(validateAssignmentSearch({ groupBy: "nonsense" }).groupBy, undefined);
});

test("the sort keeps a known column other than the default name", () => {
  assert.equal(validateAssignmentSearch({ sortBy: "bus", sortDesc: "true" }).sortBy, "bus");
  assert.equal(validateAssignmentSearch({ sortBy: "bus", sortDesc: "true" }).sortDesc, true);
  assert.equal(validateAssignmentSearch({ sortBy: "name" }).sortBy, undefined);
  assert.equal(validateAssignmentSearch({ sortBy: "nonsense" }).sortBy, undefined);
  assert.equal(validateAssignmentSearch({ sortDesc: true }).sortDesc, true);
});

const bg = new Intl.Collator("bg");
const A = { id: "a", name: "Автобус 1" };
const B = { id: "b", name: "Автобус 2" };

test("those in another coach than most of the group are picked, those without too", () => {
  const rows = [
    { id: 1, bus: A },
    { id: 2, bus: A },
    { id: 3, bus: B },
    { id: 4, bus: null },
  ];
  const odd = inOtherCoach(rows, (r) => r.bus, bg);
  assert.deepEqual([...odd].map((r) => r.id), [3, 4]);
});

test("when most of a group have no coach, those with one are picked", () => {
  const rows = [
    { id: 1, bus: null },
    { id: 2, bus: null },
    { id: 3, bus: A },
  ];
  assert.deepEqual([...inOtherCoach(rows, (r) => r.bus, bg)].map((r) => r.id), [3]);
});

test("on a tie the first coach by name is the group's own", () => {
  const rows = [
    { id: 1, bus: B },
    { id: 2, bus: A },
  ];
  assert.deepEqual([...inOtherCoach(rows, (r) => r.bus, bg)].map((r) => r.id), [1]);
});
