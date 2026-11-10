import assert from "node:assert/strict";
import test from "node:test";
import {
  applyTurnInChanges,
  categoryMembers,
  setLineTurnedIn,
  turnInLines,
  turnInUnits,
} from "../src/ui/lib/turnInUnits.ts";

const p = (code, extra = {}) => ({
  p: {
    registrationId: `r${code}`,
    participationId: `pt${code}`,
    isMain: true,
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

// One person in Рецитал (main) and Анекдот, each with its own turn-in and group.
const person = (extra = {}) => ({
  id: "r1",
  basics: { code: "1", givenName: "Иван", middleName: null, familyName: "Петров", shortName: "Иван Петров" },
  turnIn: {
    turnedInAt: "2026-01-01T10:00:00Z",
    attended: true,
    willAttend: true,
    participantGroup: null,
    participations: [
      { id: "pa", isMain: true, categoryId: "rec", subcategoryId: "s1", participantGroup: null, turnedInAt: "2026-01-01T10:00:00Z" },
      { id: "pb", isMain: false, categoryId: "an", subcategoryId: null, participantGroup: g1, turnedInAt: null },
    ],
    ...extra,
  },
});

test("a person in two categories is two lines with their own state", () => {
  const lines = turnInLines(person());
  assert.deepEqual(
    lines.map((l) => [l.participationId, l.isMain, l.categoryId, l.turnedInAt, l.participantGroup?.id ?? null]),
    [
      ["pa", true, "rec", "2026-01-01T10:00:00Z", null],
      ["pb", false, "an", null, "g1"],
    ],
  );
  assert.equal(lines[0].fullName, "Иван Петров");
});

test("an empty main participation with nothing else gives no line", () => {
  const row = person();
  row.turnIn.participations = [
    { id: "pa", isMain: true, categoryId: null, subcategoryId: null, participantGroup: null, turnedInAt: null },
  ];
  assert.deepEqual(turnInLines(row), []);
  row.turnIn.participations.push({ id: "pb", isMain: false, categoryId: "an", subcategoryId: null, participantGroup: null, turnedInAt: null });
  assert.deepEqual(turnInLines(row).map((l) => l.participationId), ["pb"]);
});

test("marking one line turned in leaves the other alone", () => {
  const lines = setLineTurnedIn(turnInLines(person()), "pb", "2026-01-01T11:00:00Z");
  assert.deepEqual(lines.map((l) => l.turnedInAt), ["2026-01-01T10:00:00Z", "2026-01-01T11:00:00Z"]);
});

const change = (extra = {}) => ({
  registrationId: "r1",
  active: true,
  turnedInAt: "2026-01-01T10:00:00Z",
  attended: true,
  willAttend: true,
  participations: person().turnIn.participations,
  ...extra,
});

test("a live change for one participation flips only its line", () => {
  const lines = turnInLines(person());
  const parts = person().turnIn.participations;
  parts[1].turnedInAt = "2026-01-01T12:00:00Z";
  const out = applyTurnInChanges(lines, [change({ participations: parts })], new Set());
  assert.equal(out.reload, false);
  assert.deepEqual(out.changed, ["pb"]);
  assert.deepEqual(out.rows.map((l) => l.turnedInAt), ["2026-01-01T10:00:00Z", "2026-01-01T12:00:00Z"]);
});

test("a line being saved is left alone; the person's flags reach all lines", () => {
  const lines = turnInLines(person());
  const parts = person().turnIn.participations;
  parts[0].turnedInAt = null;
  const out = applyTurnInChanges(lines, [change({ participations: parts, willAttend: false })], new Set(["pa"]));
  assert.deepEqual(out.changed, ["pb"]);
  assert.equal(out.rows[0].turnedInAt, "2026-01-01T10:00:00Z");
  assert.equal(out.rows[1].willAttend, false);
});

test("a participation added or a registration cancelled reloads", () => {
  const lines = turnInLines(person());
  const parts = [...person().turnIn.participations, { id: "pc", isMain: false, categoryId: "x", subcategoryId: null, participantGroup: null, turnedInAt: null }];
  assert.equal(applyTurnInChanges(lines, [change({ participations: parts })], new Set()).reload, true);
  assert.equal(applyTurnInChanges(lines, [change({ active: false })], new Set()).reload, true);
  // A person with no category on the desk is not a reason to reload.
  const none = change({ registrationId: "r9", participations: [{ id: "px", isMain: true, categoryId: null, subcategoryId: null, participantGroup: null, turnedInAt: null }] });
  assert.equal(applyTurnInChanges(lines, [none], new Set()).reload, false);
});

test("one person in two groups appears in both, in their own category", () => {
  const g2 = { id: "g2", name: "Мълния" };
  const other = person();
  other.id = "r2";
  other.basics.code = "2";
  other.turnIn.participations[1].participantGroup = g1;
  const a = person();
  a.turnIn.participations[0].participantGroup = g2;
  a.turnIn.participations[0].categoryId = "an2";
  const lines = [a, other].flatMap(turnInLines);
  const units = turnInUnits(lines.map((p) => ({ p })), new Set(["rec", "an", "an2"]));
  const named = units.filter((u) => u.group);
  assert.deepEqual(
    named.map((u) => [u.group.name, u.group.members.map((m) => m.code)]).sort(),
    [["Мълния", ["1"]], ["Ракета", ["1", "2"]]],
  );
  assert.equal(units.filter((u) => u.blocked === "no_group").length, 1);
});

test("group members are those with a participation in the category", () => {
  const rows = [person(), { ...person(), id: "r3", turnIn: { ...person().turnIn, participations: [person().turnIn.participations[0]] } }];
  const members = categoryMembers(rows, "an");
  assert.deepEqual(members.map((m) => [m.row.id, m.participation.id, m.participation.participantGroup?.id]), [["r1", "pb", "g1"]]);
  assert.equal(categoryMembers(rows, "rec").length, 2);
});
