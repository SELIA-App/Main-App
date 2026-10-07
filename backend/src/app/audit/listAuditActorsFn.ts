import type {
  AuditActorKind,
  AuditLogRepository,
  ListAuditActorsQuery,
  ParticipantDirectory,
} from "../../core";
import { resolveActorNames } from "./resolveActorNames";

export interface AuditActorView {
  subject: string;
  kind: AuditActorKind;
  /** Display name of a user actor, resolved from Logto; null for services. */
  name: string | null;
}

/**
 * Everyone who appears in the audit trail (of one event, when given) — the
 * options for the trail's actor filter. Sorted by display name.
 */
export async function listAuditActorsFn(
  query: ListAuditActorsQuery,
  dependencies: {
    auditLogRepository: AuditLogRepository;
    participantDirectory: ParticipantDirectory;
  },
): Promise<{ actors: AuditActorView[] }> {
  const rows = await dependencies.auditLogRepository.listActors({
    eventId: query.eventId,
  });
  const names = await resolveActorNames(
    rows
      .filter((row) => row.actorKind === "user")
      .map((row) => row.actorSubject),
    dependencies.participantDirectory,
  );
  const actors = rows.map((row) => ({
    subject: row.actorSubject,
    kind: row.actorKind as AuditActorKind,
    name: names.get(row.actorSubject) ?? null,
  }));
  actors.sort((a, b) =>
    (a.name ?? a.subject).localeCompare(b.name ?? b.subject, "bg"),
  );
  return { actors };
}
