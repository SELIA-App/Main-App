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
