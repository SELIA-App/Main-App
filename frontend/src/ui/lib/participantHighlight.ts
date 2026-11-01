import type { ParticipantRowDto } from "@/core/entities/participant-list";
import { exportCell, type ParticipantColumn, type ParticipantColumnContext } from "./participantColumns.ts";
import { groupKey, type ParticipantTableGroup } from "./participantGrouping.ts";

/**
 * „Оцвети различните“ in the expanded participant table: within each innermost
 * group, the participants whose compared cells differ from the rest stand out.
 * Presentation only, like the grouping it reads.
 */

/** The colours rows of other values cycle through, besides the common one. */
export const HIGHLIGHT_TONES = 6;

export interface RowHighlight {
  /** 0: the group's most common values (green); 1 to {@link HIGHLIGHT_TONES}: other values. */
  tone: number;
  /** Ids of the compared columns where the row differs from the common values, or from each other when none are common. */
  differing: ReadonlySet<string>;
}

export interface TableHighlight {
  /** By row id. */
  rows: Map<string, RowHighlight>;
  /** Rows with differences by group key; a group's count totals its inner groups. */
  differing: Map<string, number>;
}

/**
 * The shown columns „Оцвети различните“ compares: all but the grouping fields,
 * and the ones expected to differ per participant unless chosen in `choices`.
 */
export function comparedColumns(
  shown: readonly ParticipantColumn[],
  grouping: readonly string[],
  choices: Readonly<Record<string, boolean>>,
): ParticipantColumn[] {
  return shown.filter((column) => !grouping.includes(column.id) && (choices[column.id] ?? !column.individual));
}

/** The rows „Оцвети само учениците“ compares. */
export const isStudent = (row: ParticipantRowDto) => row.basics.participationRole === "student";

/**
 * Compares the rows of each innermost group by the full text of their
 * `columns` cells, only those `compares` accepts; the others are left as they
 * are. Rows with the same text share a tone; the most common text is green,
 * unless several are equally common. Rows outside green count as differing.
 */
export function highlightDifferences(
  groups: readonly ParticipantTableGroup[],
  columns: readonly ParticipantColumn[],
  context: ParticipantColumnContext,
  compares: (row: ParticipantRowDto) => boolean = () => true,
): TableHighlight {
  const highlight: TableHighlight = { rows: new Map(), differing: new Map() };
  const text = (row: ParticipantRowDto) => columns.map((column) => String(exportCell(column, row, context)));

  const compare = (rows: readonly ParticipantRowDto[]): number => {
    const texts = new Map(rows.map((row) => [row, text(row)]));
    const kinds = new Map<string, ParticipantRowDto[]>();
    for (const row of rows) {
      const key = JSON.stringify(texts.get(row));
      (kinds.get(key) ?? kinds.set(key, []).get(key)!).push(row);
    }
    const sizes = [...kinds.values()].map((members) => members.length);
    const most = Math.max(...sizes);
    const common = sizes.filter((size) => size === most).length === 1
      ? [...kinds.values()].find((members) => members.length === most)!
      : null;
    const reference = common && texts.get(common[0]!)!;
    const uneven = new Set(columns.flatMap((column, at) =>
      new Set(rows.map((row) => texts.get(row)![at])).size > 1 ? [column.id] : []));

    let tone = 0;
    for (const members of kinds.values()) {
      const isCommon = members === common;
      const current = isCommon ? 0 : (tone++ % HIGHLIGHT_TONES) + 1;
      for (const row of members) {
        const cells = texts.get(row)!;
        const differing = isCommon
          ? new Set<string>()
          : new Set(columns.flatMap((column, at) =>
            (reference ? cells[at] !== reference[at] : uneven.has(column.id)) ? [column.id] : []));
        highlight.rows.set(row.id, { tone: current, differing });
      }
    }
    return rows.length - (common?.length ?? 0);
  };

  const visit = (group: ParticipantTableGroup): number => {
    const count = group.children.length
      ? group.children.reduce((sum, child) => sum + visit(child), 0)
      : compare(group.rows.filter(compares));
    highlight.differing.set(groupKey(group.path), count);
    return count;
  };
  groups.forEach(visit);
  return highlight;
}
