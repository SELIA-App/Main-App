import type {
  AuditEntry,
  AuditLogRepository,
  AuditModule,
  ListAuditLogQuery,
} from "../../core";
import { auditActionsOfModule, auditModuleOf } from "./auditActions";
import { resolveActorNames } from "./resolveActorNames";
import {
  resolveAuditNames,
  type AuditNameDependencies,
} from "./resolveAuditNames";

export interface AuditLogEntryView extends AuditEntry {
  /** Display name of a user actor, resolved from Logto; null for services. */
  actorName: string | null;
  /** Name of the entry's event; null when it belongs to no event. */
  /** The event's short name. */
  eventName: string | null;
  /** Derived from the action; null for a route that is no longer audited. */
  module: AuditModule | null;
  /**
   * Display name of whatever the entry changed (a participant's code and
   * name, a school, a hotel, a room, …); null when the write had no single
   * object, or the row has since been deleted.
   */
  objectName: string | null;
  /**
   * The same names one by one — several when the write changed several
   * things at once (accounts added to the team, jurors, …); empty when
   * `objectName` is null.
   */
  objects: string[];
  /**
   * One line per thing the write's body lists (each jury assignment, each
   * juror added from a CSV), resolved to names; null for other writes.
   */
  objectDetails: string[] | null;
}

export interface AuditLogPage {
  entries: AuditLogEntryView[];
  /** Pass as `before` to fetch the next (older) page; null on the last page. */
  nextBefore: number | null;
}

/**
 * Newest-first page of the audit trail. Actor, event and object names are
 * resolved at read time (never stored), in batches per page.
 */
export async function listAuditLogFn(
  query: ListAuditLogQuery,
  dependencies: AuditNameDependencies & {
    auditLogRepository: AuditLogRepository;
  },
): Promise<AuditLogPage> {
  // The module filter is a set of actions; combined with an `action` filter
  // an entry must satisfy both.
  const moduleActions = query.module && auditActionsOfModule(query.module);
  const actions =
    moduleActions && query.action
      ? query.action.filter((action) => moduleActions.includes(action))
      : (query.action ?? moduleActions);
  if (actions?.length === 0) return { entries: [], nextBefore: null };

  const entries = await dependencies.auditLogRepository.list({
    eventId: query.eventId,
    noEvent: query.noEvent,
    registrationId: query.registrationId,
    actorSubject: query.actorSubject,
    actions,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    before: query.before,
    limit: query.limit,
  });

  const names = await resolveActorNames(
    entries
      .filter((entry) => entry.actorKind === "user")
      .map((entry) => entry.actorSubject),
    dependencies.participantDirectory,
  );

  const { eventNames, objectNames, objects, objectDetails } = await resolveAuditNames(
    entries,
    dependencies,
  );

  const last = entries.at(-1);
  return {
    entries: entries.map((entry) => ({
      ...entry,
      actorName: names.get(entry.actorSubject) ?? null,
      eventName: (entry.eventId && eventNames.get(entry.eventId)) || null,
      module: auditModuleOf(entry.method, entry.route),
      objectName: objectNames.get(entry.id) ?? null,
      objects: objects.get(entry.id) ?? [],
      objectDetails: objectDetails.get(entry.id) ?? null,
    })),
    nextBefore: last && entries.length === query.limit ? last.seq : null,
  };
}
