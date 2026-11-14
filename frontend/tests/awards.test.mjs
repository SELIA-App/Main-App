import assert from "node:assert/strict";
import test from "node:test";
import {
  awardees,
  awardeeTies,
  inAwardOrder,
  shuffled,
  shuffledAwardees,
  uniqueGuardians,
} from "../src/ui/lib/awards.ts";

const result = (registrationId, rank, total = 10 - (rank ?? 0)) => ({
  registrationId,
  rank,
  total,
  status: "official",
});
const scope = (participants, topN = [], groups = []) => ({
  results: { participants, ranking: participants, topNRegistrationIds: topN },
  registrations: participants.map((p) => ({ id: p.registrationId, code: p.registrationId })),
  groups,
});
const keys = (list) => list.map((a) => a.key);

test("awardees are the Top-N qualifiers, best place first", () => {
  const people = awardees(
    scope([result("a", 1), result("b", 2), result("c", 2), result("d", 3)], ["c", "a", "b"]),
  );
  assert.deepEqual(keys(people), ["a", "b", "c"]);
});

test("with no Top-N, the first 10 places, Duplicates at the cutoff included", () => {
  const ranking = Array.from({ length: 12 }, (_, i) => result(`r${i}`, Math.min(i + 1, 10)));
  assert.equal(awardees(scope(ranking)).length, 12);
  assert.deepEqual(keys(awardees(scope([result("x", 11), result("y", 1)]))), ["y"]);
});

test("a group is one awardee with its members by code", () => {
  const list = awardees(
    scope(
      [result("b", 1), result("a", 1), result("c", 2)],
      [],
      [{ id: "g1", name: "Ракета", registrationIds: ["b", "a"], awaitingFix: false }],
    ),
  );
  assert.deepEqual(keys(list), ["g1", "c"]);
  assert.deepEqual(list[0].memberIds, ["a", "b"]);
  assert.equal(list[0].group.name, "Ракета");
});

test("a group counts as one place for the first 10", () => {
  // Ten groups of two: all ten are awarded, an 11th place is not.
  const participants = [];
  const groups = [];
  for (let g = 1; g <= 11; g++) {
    participants.push(result(`m${g}a`, g), result(`m${g}b`, g));
    groups.push({ id: `g${g}`, name: `G${g}`, registrationIds: [`m${g}a`, `m${g}b`], awaitingFix: false });
  }
  const list = awardees(scope(participants, [], groups));
  assert.equal(list.length, 10);
  assert.ok(list.every((a) => a.memberIds.length === 2));
});

test("a group counts as one place for Top-N, whichever member is listed", () => {
  const list = awardees(
    scope(
      [result("a", 1), result("b", 1), result("c", 2)],
      ["b"],
      [{ id: "g1", name: "Ракета", registrationIds: ["a", "b"], awaitingFix: false }],
    ),
  );
  assert.deepEqual(keys(list), ["g1"]);
});

test("a shuffle is stable per seed and keeps every item", () => {
  const items = ["a", "b", "c", "d", "e", "f"];
  assert.deepEqual(shuffled(items, 7), shuffled(items, 7));
  assert.deepEqual([...shuffled(items, 7)].sort(), items);
});

test("shuffling awardees keeps a group whole", () => {
  const participants = [];
  const groups = [];
  for (let g = 1; g <= 5; g++) {
    participants.push(result(`m${g}a`, g), result(`m${g}b`, g));
    groups.push({ id: `g${g}`, name: `G${g}`, registrationIds: [`m${g}a`, `m${g}b`], awaitingFix: false });
  }
  const mixed = shuffled(awardees(scope(participants, [], groups)), 42);
  assert.equal(mixed.length, 5);
  for (const a of mixed) assert.equal(a.memberIds.length, 2);
  assert.deepEqual(keys(mixed).sort(), ["g1", "g2", "g3", "g4", "g5"]);
});

test("a group awaiting a fix is not among the awardees", () => {
  const list = awardees(
    scope(
      [result("a", 1), result("b", 1), result("c", 2)],
      ["a", "c"],
      [
        { id: "g1", name: "Ракета", registrationIds: ["a", "b"], awaitingFix: true },
        { id: "g2", name: "Комета", registrationIds: ["c"], awaitingFix: false },
      ],
    ),
  );
  assert.deepEqual(keys(list), ["g2"]);
});

test("additional categories come after the main ones, keeping their order", () => {
  const ordered = inAwardOrder([
    { id: "x1", additionalOnly: true },
    { id: "m1", additionalOnly: false },
    { id: "x2", additionalOnly: true },
    { id: "m2" },
  ]);
  assert.deepEqual(ordered.map((c) => c.id), ["m1", "m2", "x1", "x2"]);
});

test("one person awarded in two categories comes up in both", () => {
  const main = awardees(scope([result("p", 1), result("q", 2)]));
  const extra = awardees(scope([result("p", 1)]));
  assert.ok(keys(main).includes("p"));
  assert.ok(keys(extra).includes("p"));
});

test("Duplicates are counted per group, not per member", () => {
  const participants = [
    result("a", 1, 9),
    result("b", 1, 9),
    result("c", 2, 7),
    result("d", 3, 7),
  ];
  const groups = [{ id: "g1", name: "Ракета", registrationIds: ["a", "b"], awaitingFix: false }];
  const ties = awardeeTies(scope(participants, [], groups));
  // The group's two members sharing 9 are no Duplicate; c and d sharing 7 are.
  assert.equal(ties.has("g1"), false);
  assert.ok(ties.has("c") && ties.has("d"));
  assert.equal(ties.get("c"), ties.get("d"));
});

test("a group's guardians are listed once each, in the members' order", () => {
  assert.deepEqual(
    uniqueGuardians([
      { type: "teacher", name: "Анна Колева" },
      null,
      { type: "parent", name: "Мария Иванова" },
      { type: "teacher", name: "анна  Колева" },
      undefined,
      { type: "other", name: "Анна Колева" },
    ]),
    [
      { type: "teacher", name: "Анна Колева" },
      { type: "parent", name: "Мария Иванова" },
      { type: "other", name: "Анна Колева" },
    ],
  );
});

test("„Разбъркай“ never leaves the awardees in place order", () => {
  const ranks = (items) => items.map((a) => a.rank);
  const sorted = (items) =>
    ranks(items).every((r, i, all) => i === 0 || all[i - 1] <= r);
  // Two places, and a tie: swapping the tied pair would still read in order.
  for (const list of [
    [{ rank: 1 }, { rank: 2 }],
    [{ rank: 1 }, { rank: 1 }, { rank: 3 }],
  ]) {
    for (let seed = 0; seed < 500; seed++) {
      const mixed = shuffledAwardees(list, seed);
      assert.equal(sorted(mixed), false, `seed ${seed}: ${ranks(mixed)}`);
      assert.deepEqual(shuffledAwardees(list, seed), mixed);
    }
  }
});
