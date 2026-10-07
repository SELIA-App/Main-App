import type { ParticipantDirectory } from "../../core";

/**
 * Display names for user actors, resolved from Logto at read time (never
 * stored), one lookup per distinct subject. A failed or empty lookup maps to
 * null rather than failing the whole read.
 */
export async function resolveActorNames(
  subjects: string[],
  participantDirectory: ParticipantDirectory,
): Promise<Map<string, string | null>> {
  const unique = [...new Set(subjects)];
  await participantDirectory.ensureAllIds(unique);
  return new Map(
    await Promise.all(
      unique.map(
        async (subject) =>
          [
            subject,
            await participantDirectory
              .findById(subject)
              .then((profile) => profile?.name ?? profile?.username ?? null)
              .catch(() => null),
          ] as const,
      ),
    ),
  );
}
