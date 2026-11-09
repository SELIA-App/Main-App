import type {
  ParticipantRowDto,
  TurnInChangeDto,
  TurnInParticipantDto,
  TurnInParticipationDto,
} from "@/core/entities";

/**
 * The desk's lines for one participant row: one per participation that has a
 * category, the main one first. An empty main participation with nothing else
 * gives no line, so such a person stays off the desk.
 */
export function turnInLines(row: ParticipantRowDto): TurnInParticipantDto[] {
  const fullName = [row.basics.givenName, row.basics.middleName, row.basics.familyName]
    .filter((part): part is string => Boolean(part))
    .join(" ");
  return (row.turnIn?.participations ?? [])
    .filter((part) => part.categoryId !== null)
    .map((part) => ({
      registrationId: row.id,
      participationId: part.id,
      isMain: part.isMain,
      code: row.basics.code,
      fullName,
      categoryId: part.categoryId,
      subcategoryId: part.subcategoryId,
      turnedInAt: part.turnedInAt,
      attended: row.turnIn?.attended ?? false,
      willAttend: row.turnIn?.willAttend ?? true,
      participantGroup: part.participantGroup,
    }));
}

/**
 * The people with a participation in the category, each with that
 * participation: its group and turn-in, not the main one's. Someone whose
 * group in another category is set is still a candidate here.
 */
export function categoryMembers(
  rows: ParticipantRowDto[],
  categoryId: string,
): { row: ParticipantRowDto; participation: TurnInParticipationDto }[] {
  const members = [];
  for (const row of rows) {
    const participation = row.turnIn?.participations.find(
      (part) => part.categoryId === categoryId,
    );
    if (participation) members.push({ row, participation });
  }
  return members;
}

/** Sets one line's turn-in time and leaves the person's other lines alone. */
export function setLineTurnedIn(
  rows: TurnInParticipantDto[],
  participationId: string,
  turnedInAt: string | null,
): TurnInParticipantDto[] {
  return rows.map((row) =>
    row.participationId === participationId ? { ...row, turnedInAt } : row,
  );
}

export interface AppliedTurnInChanges {
  /** Reload the list instead: a registration or a participation came or went. */
  reload: boolean;
  rows: TurnInParticipantDto[];
  /** Participation ids of the lines whose state changed. */
  changed: string[];
}

/**
 * Applies other desks' changes line by line. A participation's turn-in changes
 * only its own line; arrival and „Няма да дойде“ change all the person's
 * lines. Lines in `saving` (by participation id) are left alone.
 */
export function applyTurnInChanges(
  rows: TurnInParticipantDto[],
  changes: TurnInChangeDto[],
  saving: ReadonlySet<string>,
): AppliedTurnInChanges {
  const byRegistration = new Map<string, TurnInParticipantDto[]>();
  for (const row of rows) {
    byRegistration.set(row.registrationId, [
      ...(byRegistration.get(row.registrationId) ?? []),
      row,
    ]);
  }
  const updates = new Map<string, Partial<TurnInParticipantDto>>();
  for (const change of changes) {
    const lines = byRegistration.get(change.registrationId) ?? [];
    const wanted = change.participations
      .filter((part) => part.categoryId !== null)
      .map((part) => part.id)
      .sort();
    const have = lines.map((line) => line.participationId).sort();
    const same =
      change.active &&
      wanted.length === have.length &&
      wanted.every((id, i) => id === have[i]);
    // Cancelled, newly there, or a participation added or removed.
    if (change.active ? !same : lines.length > 0) {
      return { reload: true, rows, changed: [] };
    }
    if (!change.active) continue;
    for (const line of lines) {
      if (saving.has(line.participationId)) continue;
      const part = change.participations.find((x) => x.id === line.participationId);
      if (!part) continue;
      if (
        line.turnedInAt !== part.turnedInAt ||
        line.attended !== change.attended ||
        line.willAttend !== change.willAttend ||
        line.participantGroup?.id !== part.participantGroup?.id
      ) {
        updates.set(line.participationId, {
          turnedInAt: part.turnedInAt,
          attended: change.attended,
          willAttend: change.willAttend,
          participantGroup: part.participantGroup,
          subcategoryId: part.subcategoryId,
        });
      }
    }
  }
  if (updates.size === 0) return { reload: false, rows, changed: [] };
  return {
    reload: false,
    rows: rows.map((row) => {
      const update = updates.get(row.participationId);
      return update ? { ...row, ...update } : row;
    }),
    changed: [...updates.keys()],
  };
}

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
