import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCertificateChanges,
  certificateLines,
  certificateTarget,
  isWritten,
  setParticipationCertificate,
  tabLines,
} from "../src/ui/lib/certificateLines.ts";

const part = (id, categoryId, extra = {}) => ({
  id,
  isMain: categoryId === null || extra.isMain === true,
  categoryId,
  categoryName: categoryId,
  subcategoryId: null,
  certificateStatus: "not_written",
  rank: null,
  laureate: false,
  ...extra,
});

const person = (id, role, participations, extra = {}) => ({
  id,
  basics: { code: id, participationRole: role, givenName: id, middleName: null, familyName: null },
  certificates: {
    certificateStatus: participations[0].certificateStatus,
    rank: participations[0].rank,
    laureate: participations[0].laureate,
    participations,
    attended: false,
    teamOrJury: false,
    ...extra,
  },
});

// A student in two categories, a teacher in Анекдот, a teacher without a category, a jury teacher.
const rows = [
  person("s1", "student", [
    part("s1-main", "solo", { isMain: true, rank: 1, laureate: true }),
    part("s1-anekdot", "anekdot", { rank: 3 }),
  ]),
  person("t1", "teacher", [
    part("t1-main", null, { certificateStatus: "written" }),
    part("t1-anekdot", "anekdot", { rank: 1, laureate: true }),
  ]),
  person("t2", "teacher", [part("t2-main", null)]),
  person("t3", "teacher", [part("t3-main", null)], { teamOrJury: true }),
  { id: "x", basics: { participationRole: "student" } },
];

const ids = (lines) => lines.map((l) => l.participationId);

test("„Всички“ lists every certificate: each category participation and each participation certificate", () => {
  assert.deepEqual(ids(tabLines(rows, { kind: "all" })), [
    "s1-main",
    "s1-anekdot",
    "t1-main",
    "t1-anekdot",
    "t2-main",
  ]);
});

test("a student in two categories has two lines, each with its own rank", () => {
  const lines = certificateLines(rows[0]);
  assert.deepEqual(lines.map((l) => [l.categoryId, l.rank, l.laureate]), [
    ["solo", 1, true],
    ["anekdot", 3, false],
  ]);
});

test("a category tab has students and non-students, each with the rank of that category", () => {
  const lines = tabLines(rows, { kind: "category", categoryId: "anekdot" });
  assert.deepEqual(lines.map((l) => [l.participationId, l.rank, l.isStudent]), [
    ["s1-anekdot", 3, true],
    ["t1-anekdot", 1, false],
  ]);
});

test("„Не ученици“ is one participation certificate per non-student, without the team and jury", () => {
  assert.deepEqual(ids(tabLines(rows, { kind: "others" })), ["t1-main", "t2-main"]);
});

test("a teacher in a category has a row in „Не ученици“ and another in the category's tab, with separate marks", () => {
  const others = tabLines(rows, { kind: "others" }).find((l) => l.registrationId === "t1");
  const category = tabLines(rows, { kind: "category", categoryId: "anekdot" }).find(
    (l) => l.registrationId === "t1",
  );
  assert.equal(others.certificateStatus, "written");
  assert.equal(category.certificateStatus, "not_written");
});

test("the main participation is sent without a category, any other by its category", () => {
  assert.deepEqual(certificateTarget({ isMain: true, categoryId: "solo" }), {});
  assert.deepEqual(certificateTarget({ isMain: true, categoryId: null }), {});
  assert.deepEqual(certificateTarget({ isMain: false, categoryId: "anekdot" }), { categoryId: "anekdot" });
});

test("marking one participation leaves the person's other lines alone", () => {
  const next = setParticipationCertificate(rows, "t1", "t1-anekdot", "written");
  const t1 = next.find((r) => r.id === "t1");
  assert.deepEqual(t1.certificates.participations.map((p) => p.certificateStatus), ["written", "written"]);
  const back = setParticipationCertificate(next, "t1", "t1-main", "not_written");
  const lines = back.find((r) => r.id === "t1").certificates;
  assert.deepEqual(lines.participations.map((p) => p.certificateStatus), ["not_written", "written"]);
  // The flat field follows the main participation.
  assert.equal(lines.certificateStatus, "not_written");
  assert.equal(next.find((r) => r.id === "s1"), rows[0]);
});

const change = (registrationId, participations, extra = {}) => ({
  registrationId,
  active: true,
  attended: false,
  participations: participations.map(([id, certificateStatus, categoryId = null]) => ({
    id,
    isMain: categoryId === null,
    categoryId,
    subcategoryId: null,
    certificateStatus,
  })),
  ...extra,
});

test("a live change on one participation does not flip another line of the person", () => {
  const applied = applyCertificateChanges(
    rows,
    [change("t1", [["t1-main", "written"], ["t1-anekdot", "written", "anekdot"]])],
    new Set(),
  );
  assert.equal(applied.reload, false);
  assert.deepEqual(applied.changed, ["t1-anekdot"]);
  const t1 = applied.rows.find((r) => r.id === "t1");
  assert.deepEqual(t1.certificates.participations.map((p) => p.certificateStatus), ["written", "written"]);
  assert.equal(applied.rows.find((r) => r.id === "s1"), rows[0]);
});

test("a line being saved is left alone, the person's other line is updated", () => {
  const applied = applyCertificateChanges(
    rows,
    [change("t1", [["t1-main", "not_written"], ["t1-anekdot", "written", "anekdot"]])],
    new Set(["t1-main"]),
  );
  const t1 = applied.rows.find((r) => r.id === "t1").certificates.participations;
  assert.deepEqual(t1.map((p) => p.certificateStatus), ["written", "written"]);
  assert.deepEqual(applied.changed, ["t1-anekdot"]);
});

test("an arrival changes all the person's lines", () => {
  const applied = applyCertificateChanges(
    rows,
    [change("s1", [["s1-main", "not_written", "solo"], ["s1-anekdot", "not_written", "anekdot"]], { attended: true })],
    new Set(),
  );
  assert.deepEqual(applied.changed.sort(), ["s1-anekdot", "s1-main"]);
  assert.equal(applied.rows.find((r) => r.id === "s1").certificates.attended, true);
});

test("a participation that came or went, or a cancelled person, reloads the list", () => {
  assert.equal(
    applyCertificateChanges(rows, [change("t2", [["t2-main", "not_written"], ["t2-new", "not_written", "anekdot"]])], new Set()).reload,
    true,
  );
  assert.equal(
    applyCertificateChanges(rows, [change("t1", [["t1-main", "written"]])], new Set()).reload,
    true,
  );
  assert.equal(
    applyCertificateChanges(rows, [change("t2", [["t2-main", "not_written"]], { active: false })], new Set()).reload,
    true,
  );
  assert.equal(
    applyCertificateChanges(rows, [change("unknown", [["u-main", "not_written"]])], new Set()).reload,
    true,
  );
});

test("an unchanged poll changes nothing", () => {
  const applied = applyCertificateChanges(
    rows,
    [change("t2", [["t2-main", "not_written"]])],
    new Set(),
  );
  assert.deepEqual(applied, { reload: false, rows, changed: [] });
});

test("written by hand is a state of its own, counted as written, and comes in from other desks", () => {
  const next = setParticipationCertificate(rows, "t1", "t1-anekdot", "handwritten");
  const t1 = next.find((r) => r.id === "t1").certificates.participations;
  assert.deepEqual(t1.map((p) => p.certificateStatus), ["written", "handwritten"]);
  assert.equal(isWritten("handwritten"), true);
  assert.equal(isWritten("written"), true);
  assert.equal(isWritten("not_written"), false);
  const applied = applyCertificateChanges(
    rows,
    [change("t1", [["t1-main", "handwritten"], ["t1-anekdot", "not_written", "anekdot"]])],
    new Set(),
  );
  assert.deepEqual(applied.changed, ["t1-main"]);
  assert.equal(
    applied.rows.find((r) => r.id === "t1").certificates.participations[0].certificateStatus,
    "handwritten",
  );
});

test("a not-needed certificate is not written, and comes in from other desks", () => {
  assert.equal(isWritten("not_needed"), false);
  const applied = applyCertificateChanges(
    rows,
    [change("t1", [["t1-main", "not_needed"], ["t1-anekdot", "not_written", "anekdot"]])],
    new Set(),
  );
  assert.deepEqual(applied.changed, ["t1-main"]);
  assert.equal(
    applied.rows.find((r) => r.id === "t1").certificates.participations[0].certificateStatus,
    "not_needed",
  );
});
