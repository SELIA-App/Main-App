import assert from "node:assert/strict";
import test from "node:test";
import { turnInUnits } from "../src/ui/lib/turnInUnits.ts";

const p = (code, extra = {}) => ({
  p: {
    registrationId: `r${code}`,
    code,
    fullName: `Име ${code}`,
    categoryId: "it",
    subcategoryId: null,
    turnedInAt: null,
    attended: true,
    willAttend: true,
    participantGroup: null,
    ...extra,
  },
  category: "ИТ",
  subcategory: "",
});

const g1 = { id: "g1", name: "Ракета" };

test("a group category's groups are one line each, those without a group first", () => {
  const units = turnInUnits(
    [
      p("12", { participantGroup: g1 }),
      p("11", { participantGroup: g1, attended: false }),
      p("13"),
      p("20", { categoryId: "math" }),
    ],
    new Set(["it"]),
  );
  assert.deepEqual(
    units.map((u) => [u.row.p.code, u.group?.name ?? null, u.blocked]),
    [
      ["13", null, "no_group"],
      ["11", "Ракета", null],
      ["20", null, null],
    ],
  );
  const group = units[1];
  assert.deepEqual(group.group.members.map((m) => m.code), ["11", "12"]);
  assert.equal(group.row.p.attended, false);
});

test("a member marked „Няма да дойде“ blocks the group without greying it", () => {
  const [unit] = turnInUnits(
    [p("11", { participantGroup: g1, willAttend: false }), p("12", { participantGroup: g1 })],
    new Set(["it"]),
  );
  assert.equal(unit.blocked, "member_not_coming");
  assert.equal(unit.row.p.willAttend, true);
});

test("in an individual category „Няма да дойде“ goes last", () => {
  const units = turnInUnits([p("1", { willAttend: false }), p("2")], new Set());
  assert.deepEqual(units.map((u) => u.row.p.code), ["2", "1"]);
});
