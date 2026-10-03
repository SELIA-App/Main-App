import type {
  AuditEntry,
  AuditLogRepository,
  ListAuditLogQuery,
  ParticipantDirectory,
} from "../../core";

export interface AuditLogEntryView extends AuditEntry {
  /** Display name of a user actor, resolved from Logto; null for services. */
  actorName: string | null;
}

export interface AuditLogPage {
  entries: AuditLogEntryView[];
  /** Pass as `before` to fetch the next (older) page; null on the last page. */
  nextBefore: number | null;
}

/**
 * Newest-first page of the audit trail. Actor names are resolved from Logto
 * at read time (never stored), one lookup per distinct actor.
 */
export async function listAuditLogFn(
  query: ListAuditLogQuery,
  dependencies: {
    auditLogRepository: AuditLogRepository;
    participantDirectory: ParticipantDirectory;
  },
): Promise<AuditLogPage> {
  const entries = await dependencies.auditLogRepository.list({
    eventId: query.eventId,
    registrationId: query.registrationId,
    actorSubject: query.actorSubject,
    before: query.before,
    limit: query.limit,
  });

  const userSubjects = [
    ...new Set(
      entries
        .filter((entry) => entry.actorKind === "user")
        .map((entry) => entry.actorSubject),
    ),
  ];

  await dependencies.participantDirectory.ensureAllIds(userSubjects);

  const names = new Map(
    await Promise.all(
      userSubjects.map(
        async (subject) =>
          [
            subject,
            await dependencies.participantDirectory
              .findById(subject)
              .then((profile) => profile?.name ?? profile?.username ?? null)
              .catch(() => null),
          ] as const,
      ),
    ),
  );

  const last = entries.at(-1);
  return {
    entries: entries.map((entry) => ({
      ...entry,
      actorName: names.get(entry.actorSubject) ?? null,
    })),
    nextBefore:
      last && entries.length === query.limit ? last.seq : null,
  };
}
