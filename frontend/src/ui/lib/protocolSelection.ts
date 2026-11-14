import type { ProtocolExportScope, ProtocolScopeWarnings } from "@/core/entities";

/** What is ticked for one exportable scope: its public and its internal protocol. */
export interface ScopeChoice {
  public: boolean;
  internal: boolean;
}

/** A tick per scope, by `scopeKey`. */
export type ProtocolSelection = Record<string, ScopeChoice>;

export type CheckState = boolean | "indeterminate";

export const scopeKey = (w: Pick<ProtocolScopeWarnings, "categoryId" | "subcategoryId">) =>
  `${w.categoryId}:${w.subcategoryId ?? "-"}`;

/** A scope with no participants cannot be exported. */
export const isExportable = (w: ProtocolScopeWarnings) => w.participantCount > 0;

export interface ProtocolCategoryNode {
  categoryId: string;
  categoryName: string;
  /** The age groups, or the category itself (subcategoryId null) when it has none. */
  entries: ProtocolScopeWarnings[];
}

/** Warnings grouped by category, in the order the server gave them. */
export function protocolTree(warnings: ProtocolScopeWarnings[]): ProtocolCategoryNode[] {
  const nodes = new Map<string, ProtocolCategoryNode>();
  for (const w of warnings) {
    const node = nodes.get(w.categoryId);
    if (node) node.entries.push(w);
    else nodes.set(w.categoryId, { categoryId: w.categoryId, categoryName: w.categoryName, entries: [w] });
  }
  return [...nodes.values()];
}

/** Everything ticked, except scopes without participants. */
export function initialSelection(warnings: ProtocolScopeWarnings[]): ProtocolSelection {
  return Object.fromEntries(
    warnings.map((w) => [scopeKey(w), { public: isExportable(w), internal: isExportable(w) }]),
  );
}

const choiceOf = (selection: ProtocolSelection, w: ProtocolScopeWarnings): ScopeChoice =>
  selection[scopeKey(w)] ?? { public: false, internal: false };

/** All, some or none of the exportable ticks under `entries` (one kind, or both when `kind` is omitted). */
export function checkState(
  entries: ProtocolScopeWarnings[],
  selection: ProtocolSelection,
  kind?: keyof ScopeChoice,
): CheckState {
  const flags = entries
    .filter(isExportable)
    .flatMap((w) => {
      const c = choiceOf(selection, w);
      return kind ? [c[kind]] : [c.public, c.internal];
    });
  if (flags.length === 0) return false;
  if (flags.every(Boolean)) return true;
  return flags.some(Boolean) ? "indeterminate" : false;
}

/** Ticks or clears `kind` (or both) for every exportable entry; an indeterminate click ticks all. */
export function setChecked(
  selection: ProtocolSelection,
  entries: ProtocolScopeWarnings[],
  checked: boolean,
  kind?: keyof ScopeChoice,
): ProtocolSelection {
  const next = { ...selection };
  for (const w of entries.filter(isExportable)) {
    const c = choiceOf(selection, w);
    next[scopeKey(w)] = kind
      ? { ...c, [kind]: checked }
      : { public: checked, internal: checked };
  }
  return next;
}

/** The scopes to send: the ticked, exportable ones. */
export function selectedScopes(
  warnings: ProtocolScopeWarnings[],
  selection: ProtocolSelection,
): ProtocolExportScope[] {
  return warnings.filter(isExportable).flatMap((w) => {
    const c = choiceOf(selection, w);
    return c.public || c.internal
      ? [{ categoryId: w.categoryId, subcategoryId: w.subcategoryId, ...c }]
      : [];
  });
}

/** Warnings worth showing before the export, for the ticked scopes only. */
export interface ProtocolWarningLine {
  key: string;
  scopeName: string;
  messages: string[];
}

export function warningLines(
  warnings: ProtocolScopeWarnings[],
  selection: ProtocolSelection,
): ProtocolWarningLine[] {
  const lines: ProtocolWarningLine[] = [];
  for (const w of warnings.filter(isExportable)) {
    const c = choiceOf(selection, w);
    if (!c.public && !c.internal) continue;
    const messages: string[] = [];
    if (w.pendingCount > 0) messages.push(`${w.pendingCount} в очакване`);
    if (w.unfinishedDraftCount > 0) {
      messages.push(`${w.unfinishedDraftCount} незавършени оценки на журита`);
    }
    if (w.noCurrentPhaseWithTopN) {
      messages.push(
        "Не е избран текущ етап, затова ограничението до класираните за етап „Само Top-N“ не е приложено.",
      );
    }
    if (messages.length > 0) {
      lines.push({
        key: scopeKey(w),
        scopeName: w.subcategoryName ? `${w.categoryName} · ${w.subcategoryName}` : w.categoryName,
        messages,
      });
    }
  }
  return lines;
}

/** What the export form holds when „Експорт“ is pressed. */
export interface ExportFormState {
  hasFile: boolean;
  loading: boolean;
  scopeCount: number;
  includeAbsent: boolean;
  absentText: string;
}

/** Why „Експорт“ cannot be pressed yet (shown when hovering it), or null when it can. */
export function exportBlocker(form: ExportFormState): string | null {
  if (!form.hasFile) return "Изберете файл в „Шаблон (.xlsx)“.";
  if (form.loading) return "Изчакайте проверката за проблеми.";
  if (form.scopeCount === 0) return "Отметнете поне един протокол в „Какво да се включи“.";
  if (form.includeAbsent && form.absentText.trim() === "") {
    return "Попълнете „Текст за неявилите се“ или махнете отметката пред него.";
  }
  return null;
}
