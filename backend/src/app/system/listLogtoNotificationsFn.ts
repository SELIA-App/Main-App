import type {
  ListLogtoNotificationsQuery,
  LogtoNotificationLog,
  LogtoNotificationPageView,
  ParticipantDirectory,
} from "../../core";
import { resolveActorNames } from "../audit/resolveActorNames";

/** Only digits, spaces, `+`, `-`, `(`, `)` — a typed phone number. */
const PHONE_LIKE = /^[\d\s+\-()]+$/;

/**
 * Phones are stored as bare digits ("359888123456") in the log, so a phone
 * typed with a plus/spaces/dashes is reduced to its digits. E-mails and Logto
 * ids go through unchanged.
 */
export function normalizeNotificationQuery(q: string | undefined) {
  if (q === undefined) return undefined;
  return PHONE_LIKE.test(q) ? q.replace(/\D/g, "") : q;
}

/**
 * The Logto notification log (latest 100, or the matches of a search), each
 * entry with its user's display name resolved from Logto (null when unknown).
 */
export async function listLogtoNotificationsFn(
  query: ListLogtoNotificationsQuery,
  dependencies: {
    logtoNotificationLog: LogtoNotificationLog;
    participantDirectory: ParticipantDirectory;
  },
): Promise<LogtoNotificationPageView> {
  const page = await dependencies.logtoNotificationLog.search(
    normalizeNotificationQuery(query.q),
  );
  const names = await resolveActorNames(
    page.entries.flatMap((e) => (e.logtoUserId ? [e.logtoUserId] : [])),
    dependencies.participantDirectory,
  );
  return {
    truncated: page.truncated,
    entries: page.entries.map((entry) => ({
      ...entry,
      userName: entry.logtoUserId
        ? (names.get(entry.logtoUserId) ?? null)
        : null,
    })),
  };
}
