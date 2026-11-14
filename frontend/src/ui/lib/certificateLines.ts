import type {
  CertificateChangeDto,
  CertificateStatus,
  CertificateParticipationDto,
  ParticipantRowDto,
} from "@/core/entities";

/**
 * One line on the certificates page: a participation with its own mark, rank
 * and laureate status. A person has a line for each participation, so a
 * teacher in a category has two (one for taking part, one for the category),
 * each marked on its own.
 */
export interface CertificateLine {
  registrationId: string;
  participationId: string;
  isMain: boolean;
  /** Null: the empty main participation, the certificate for taking part. */
  categoryId: string | null;
  categoryName: string | null;
  subcategoryId: string | null;
  certificateStatus: CertificateStatus;
  rank: number | null;
  laureate: boolean;
  attended: boolean;
  teamOrJury: boolean;
  isStudent: boolean;
}

/** The tab on the page: every certificate, one category, or the participation certificates. */
export type CertificateTab =
  | { kind: "all" }
  | { kind: "category"; categoryId: string }
  | { kind: "others" };

/** The lines of one participant row, the main participation first. */
export function certificateLines(row: ParticipantRowDto): CertificateLine[] {
  const certificates = row.certificates;
  if (!certificates) return [];
  return certificates.participations.map((part) => ({
    registrationId: row.id,
    participationId: part.id,
    isMain: part.isMain,
    categoryId: part.categoryId,
    categoryName: part.categoryName ?? null,
    subcategoryId: part.subcategoryId,
    certificateStatus: part.certificateStatus,
    rank: part.rank,
    laureate: part.laureate,
    attended: certificates.attended,
    teamOrJury: certificates.teamOrJury,
    isStudent: row.basics.participationRole === "student",
  }));
}

/**
 * Whether a line belongs on the tab.
 * - „Всички“: every certificate of the event — each participation in a
 *   category and each „Не ученици“ certificate; a student in two categories has
 *   two lines, a director in a category has two (the category and taking part).
 * - A category: everyone with a participation in it, students and non-students.
 * - „Не ученици“: the empty main participation of each non-student, except the
 *   event's team and jury.
 */
export function onTab(line: CertificateLine, tab: CertificateTab): boolean {
  switch (tab.kind) {
    case "all":
      return line.categoryId !== null || onTab(line, { kind: "others" });
    case "category":
      return line.categoryId === tab.categoryId;
    case "others":
      return line.isMain && !line.isStudent && !line.teamOrJury;
  }
}

/** The lines of all rows on the tab. */
export function tabLines(
  rows: ParticipantRowDto[],
  tab: CertificateTab,
): CertificateLine[] {
  return rows.flatMap(certificateLines).filter((line) => onTab(line, tab));
}

/** What to send for a line: the main participation by omission, any other by its category. */
export function certificateTarget(line: {
  isMain: boolean;
  categoryId: string | null;
}): { categoryId?: string } {
  return !line.isMain && line.categoryId ? { categoryId: line.categoryId } : {};
}

function withParticipations(
  row: ParticipantRowDto,
  change: (part: CertificateParticipationDto) => CertificateParticipationDto,
): ParticipantRowDto {
  if (!row.certificates) return row;
  const participations = row.certificates.participations.map(change);
  const main = participations.find((part) => part.isMain);
  return {
    ...row,
    certificates: {
      ...row.certificates,
      participations,
      certificateStatus: main?.certificateStatus ?? row.certificates.certificateStatus,
    },
  };
}

/** Written in either way: a handwritten certificate counts as written. */
export const isWritten = (status: CertificateStatus) =>
  status === "written" || status === "handwritten";

/** Sets one participation's certificate and leaves the person's other lines alone. */
export function setParticipationCertificate(
  rows: ParticipantRowDto[],
  registrationId: string,
  participationId: string,
  certificateStatus: CertificateStatus,
): ParticipantRowDto[] {
  return rows.map((row) =>
    row.id === registrationId
      ? withParticipations(row, (part) =>
          part.id === participationId ? { ...part, certificateStatus } : part,
        )
      : row,
  );
}

/** A participation's certificate, or undefined when the person has no such participation. */
export function certificateStatusOf(
  rows: ParticipantRowDto[],
  registrationId: string,
  participationId: string,
): CertificateStatus | undefined {
  return rows
    .find((row) => row.id === registrationId)
    ?.certificates?.participations.find((part) => part.id === participationId)
    ?.certificateStatus;
}

export interface AppliedCertificateChanges {
  /** Reload the list instead: a registration or a participation came or went. */
  reload: boolean;
  rows: ParticipantRowDto[];
  /** Participation ids of the lines whose state changed. */
  changed: string[];
}

/**
 * Applies other desks' changes line by line. A participation's mark changes
 * only its own line; arrival changes all the person's lines. Lines in `saving`
 * (by participation id) are left alone. A registration the list does not have,
 * a cancelled one, or a participation added or removed reloads the list.
 */
export function applyCertificateChanges(
  rows: ParticipantRowDto[],
  changes: CertificateChangeDto[],
  saving: ReadonlySet<string>,
): AppliedCertificateChanges {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const next = new Map<string, ParticipantRowDto>();
  const changed = new Set<string>();
  for (const change of changes) {
    const row = byId.get(change.registrationId);
    if (byId.has(change.registrationId) !== change.active) {
      return { reload: true, rows, changed: [] };
    }
    if (!row || !change.active || !row.certificates) continue;
    const have = row.certificates.participations.map((part) => part.id).sort();
    const wanted = change.participations.map((part) => part.id).sort();
    if (have.length !== wanted.length || have.some((id, i) => id !== wanted[i])) {
      return { reload: true, rows, changed: [] };
    }
    let updated = row;
    for (const part of change.participations) {
      const mine = row.certificates.participations.find((x) => x.id === part.id)!;
      if (saving.has(part.id) || mine.certificateStatus === part.certificateStatus) continue;
      updated = withParticipations(updated, (x) =>
        x.id === part.id ? { ...x, certificateStatus: part.certificateStatus } : x,
      );
      changed.add(part.id);
    }
    if (row.certificates.attended !== change.attended) {
      updated = {
        ...updated,
        certificates: { ...updated.certificates!, attended: change.attended },
      };
      for (const part of row.certificates.participations) changed.add(part.id);
    }
    if (updated !== row) next.set(row.id, updated);
  }
  if (next.size === 0) return { reload: false, rows, changed: [] };
  return {
    reload: false,
    rows: rows.map((row) => next.get(row.id) ?? row),
    changed: [...changed],
  };
}
