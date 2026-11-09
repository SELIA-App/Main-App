import assert from "node:assert/strict";
import test from "node:test";
import { rankingRows } from "../src/ui/lib/rankingRows.ts";

const result = (registrationId, rank, total) => ({ registrationId, rank, total, status: "official" });

test("a group category ranks one row per group, with its members' codes", () => {
  const rows = rankingRows({
    results: {
      participants: [result("b", 1, 9), result("a", 1, 9), result("c", 2, 5)],
      ranking: [],
      topNRegistrationIds: [],
    },
    registrations: [
      { id: "a", code: "101" },
      { id: "b", code: "102" },
      { id: "c", code: "103" },
    ],
    groups: [
      { id: "g1", name: "Ракета", registrationIds: ["b", "a"] },
      { id: "g2", name: "Комета", registrationIds: ["c"] },
    ],
  });
  assert.deepEqual(
    rows.map((r) => [r.result.registrationId, r.group?.name, r.group?.codes]),
    [
      ["a", "Ракета", ["101", "102"]],
      ["c", "Комета", ["103"]],
    ],
  );
});

test("an individual category keeps one row per participant", () => {
  const rows = rankingRows({
    results: { participants: [result("a", 1, 9)], ranking: [], topNRegistrationIds: [] },
    registrations: [{ id: "a", code: "101" }],
    groups: [],
  });
  assert.deepEqual(rows.map((r) => [r.result.registrationId, r.group]), [["a", null]]);
});

import { awaitingFixGroups } from "../src/ui/lib/rankingRows.ts";

const fixture = () => ({
  results: {
    participants: [result("a", 1, 9), result("b", 1, 9), result("c", null, 5), result("d", null, 4)],
    ranking: [],
    topNRegistrationIds: ["c", "d"],
  },
  registrations: [
    { id: "a", code: "101" },
    { id: "b", code: "102" },
    { id: "c", code: "104" },
    { id: "d", code: "103" },
  ],
  groups: [
    { id: "g1", name: "Ракета", registrationIds: ["a", "b"], awaitingFix: false },
    { id: "g2", name: "Комета", registrationIds: ["c", "d"], awaitingFix: true },
  ],
});

test("groups awaiting a fix are not among the places", () => {
  const rows = rankingRows(fixture());
  assert.deepEqual(rows.map((r) => r.group?.name), ["Ракета"]);
});

test("groups awaiting a fix are listed apart, with members in code order", () => {
  assert.deepEqual(awaitingFixGroups(fixture()), [
    { id: "g2", name: "Комета", codes: ["103", "104"] },
  ]);
});

test("when every group awaits a fix there are no places", () => {
  const data = fixture();
  data.groups[0].awaitingFix = true;
  assert.deepEqual(rankingRows(data), []);
  assert.equal(awaitingFixGroups(data).length, 2);
});

test("no groups awaiting a fix gives an empty block", () => {
  const data = fixture();
  data.groups[1].awaitingFix = false;
  assert.deepEqual(awaitingFixGroups(data), []);
  assert.equal(rankingRows(data).length, 2);
});
