import assert from "node:assert/strict";
import test from "node:test";
import { awardees, shuffled } from "../src/ui/lib/awards.ts";

const result = (registrationId, rank) => ({ registrationId, rank });

test("awardees are the Top-N qualifiers, best place first", () => {
  const people = awardees({
    participants: [],
    ranking: [result("a", 1), result("b", 2), result("c", 2), result("d", 3)],
    topNRegistrationIds: ["c", "a", "b"],
  });
  assert.deepEqual(people.map((p) => p.registrationId), ["a", "b", "c"]);
});

test("with no Top-N, the first 10 places, Duplicates at the cutoff included", () => {
  const ranking = Array.from({ length: 12 }, (_, i) => result(`r${i}`, Math.min(i + 1, 10)));
  const people = awardees({ participants: [], ranking, topNRegistrationIds: [] });
  assert.equal(people.length, 12);
  assert.deepEqual(
    awardees({
      participants: [],
      ranking: [result("x", 11), result("y", 1)],
      topNRegistrationIds: [],
    }).map((p) => p.registrationId),
    ["y"],
  );
});

test("a shuffle is stable per seed and keeps every item", () => {
  const items = ["a", "b", "c", "d", "e", "f"];
  assert.deepEqual(shuffled(items, 7), shuffled(items, 7));
  assert.deepEqual([...shuffled(items, 7)].sort(), items);
});
