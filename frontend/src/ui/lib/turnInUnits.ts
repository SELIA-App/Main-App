import type { TurnInParticipantDto } from "@/core/entities";

/** One line on the turn-in desk: a participant, or a whole Participant group. */
export interface TurnInUnit<T extends { p: TurnInParticipantDto }> {
  /** The participant, or the group's first member by code, who stands for it. */
  row: T;
  /** A group category's Participant group, with every member; null otherwise. */
  group: { id: string; name: string; members: TurnInParticipantDto[] } | null;
  /**
   * Why it cannot be turned in: no group yet in a group category, or a member
   * marked „Няма да дойде“.
   */
  blocked: "no_group" | "member_not_coming" | null;
}

const byCode = (a: TurnInParticipantDto, b: TurnInParticipantDto) =>
  a.code.localeCompare(b.code, "bg", { numeric: true });

/**
 * The desk's lines: in a group category one per group (turned in together)
 * and those without a group first, blocked; elsewhere one per participant,
 * „Няма да дойде“ last.
 */
export function turnInUnits<T extends { p: TurnInParticipantDto }>(
  rows: T[],
  groupCategoryIds: ReadonlySet<string>,
): TurnInUnit<T>[] {
  const units: TurnInUnit<T>[] = [];
  const byGroup = new Map<string, T[]>();
  for (const row of rows) {
    const inGroupCategory =
      row.p.categoryId !== null && groupCategoryIds.has(row.p.categoryId);
    if (!inGroupCategory) {
      units.push({ row, group: null, blocked: null });
    } else if (!row.p.participantGroup) {
      units.push({ row, group: null, blocked: "no_group" });
    } else {
      const id = row.p.participantGroup.id;
      byGroup.set(id, [...(byGroup.get(id) ?? []), row]);
    }
  }
  for (const members of byGroup.values()) {
    members.sort((a, b) => byCode(a.p, b.p));
    const lead = members[0]!;
    const group = lead.p.participantGroup!;
    units.push({
      // The group goes grey only through its warning, not as „Няма да дойде“.
      row: {
        ...lead,
        p: {
          ...lead.p,
          willAttend: true,
          attended: members.every((m) => m.p.attended),
        },
      },
      group: { id: group.id, name: group.name, members: members.map((m) => m.p) },
      blocked: members.some((m) => !m.p.willAttend) ? "member_not_coming" : null,
    });
  }
  const rank = (u: TurnInUnit<T>) =>
    u.blocked === "no_group" ? 0 : u.row.p.willAttend ? 1 : 2;
  return units.sort(
    (a, b) => rank(a) - rank(b) || byCode(a.row.p, b.row.p),
  );
}
