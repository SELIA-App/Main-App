import type { ParticipantDirectory } from "../../core";

/** The directory lookups that name people (Owners, writers, escorts). */
export type NameDirectory = Pick<ParticipantDirectory, "ensureAllIds" | "findById">;

/**
 * Names by subject for the given people, from the Logto
 * directory; null for an account it does not know.
 */
export async function personNameMap(
  participantDirectory: NameDirectory,
  subjects: Iterable<string | null | undefined>,
): Promise<Map<string, string | null>> {
  const unique = [
    ...new Set([...subjects].filter((s): s is string => Boolean(s))),
  ];
  if (unique.length === 0) return new Map();
  await participantDirectory.ensureAllIds(unique);
  const profiles = await Promise.all(
    unique.map((subject) => participantDirectory.findById(subject)),
  );
  return new Map(unique.map((subject, i) => [subject, profiles[i]?.name ?? null]));
}
