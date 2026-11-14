import assert from "node:assert/strict";
import test from "node:test";
import { filenameFromDisposition } from "../src/lib/contentDisposition.ts";
import {
  checkState,
  exportBlocker,
  initialSelection,
  protocolTree,
  selectedScopes,
  setChecked,
  warningLines,
} from "../src/ui/lib/protocolSelection.ts";

const w = (categoryId, subcategoryId, participantCount, extra = {}) => ({
  categoryId,
  subcategoryId,
  categoryName: `К${categoryId}`,
  subcategoryName: subcategoryId ? `Г${subcategoryId}` : null,
  participantCount,
  pendingCount: 0,
  unfinishedDraftCount: 0,
  noCurrentPhaseWithTopN: false,
  ...extra,
});

const warnings = [w("a", "1", 3), w("a", "2", 0), w("b", null, 2, { pendingCount: 2 })];

test("the tree groups age groups under their category", () => {
  const tree = protocolTree(warnings);
  assert.deepEqual(tree.map((n) => [n.categoryId, n.entries.length]), [["a", 2], ["b", 1]]);
});

test("everything is ticked except scopes without participants", () => {
  const sel = initialSelection(warnings);
  assert.deepEqual(sel["a:2"], { public: false, internal: false });
  assert.equal(checkState(protocolTree(warnings)[0].entries, sel), true);
  assert.deepEqual(selectedScopes(warnings, sel).map((s) => s.subcategoryId), ["1", null]);
});

test("a category is indeterminate when one kind is cleared, and clicking ticks all", () => {
  const entries = protocolTree(warnings)[0].entries;
  let sel = setChecked(initialSelection(warnings), entries, false, "internal");
  assert.equal(checkState(entries, sel), "indeterminate");
  assert.equal(checkState(entries, sel, "public"), true);
  sel = setChecked(sel, entries, true);
  assert.equal(checkState(entries, sel), true);
  sel = setChecked(sel, entries, false);
  assert.equal(checkState(entries, sel), false);
  assert.deepEqual(selectedScopes(warnings, sel).map((s) => s.categoryId), ["b"]);
});

test("warnings show only for ticked scopes", () => {
  const sel = initialSelection(warnings);
  assert.deepEqual(warningLines(warnings, sel).map((l) => l.messages), [["2 в очакване"]]);
  const none = setChecked(sel, [warnings[2]], false);
  assert.deepEqual(warningLines(warnings, none), []);
});

test("the file name comes from filename*, decoded", () => {
  const name = "протоколи-ТЕСТ.xlsx";
  assert.equal(
    filenameFromDisposition(
      `attachment; filename="_.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
    ),
    name,
  );
  assert.equal(filenameFromDisposition('attachment; filename="a.xlsx"'), "a.xlsx");
  assert.equal(filenameFromDisposition(null), null);
});

test("the absent text is needed only while the absent are included", () => {
  const form = { hasFile: true, loading: false, scopeCount: 1, includeAbsent: true, absentText: "не се явил" };
  assert.equal(exportBlocker(form), null);
  assert.match(exportBlocker({ ...form, absentText: "  " }), /Текст за неявилите се/);
  assert.equal(exportBlocker({ ...form, includeAbsent: false, absentText: "" }), null);
  assert.match(exportBlocker({ ...form, hasFile: false }), /Шаблон/);
  assert.match(exportBlocker({ ...form, scopeCount: 0 }), /Какво да се включи/);
});
