import type { ParticipantDirectory } from "../../core";

export interface JudgeSummary {
  subject: string;
  name: string | null;
  email: string | null;
  username: string | null;
}

/**
 * Users eligible to be assigned as jury — everyone whose Logto role grants
 * `manage:scores`. Used by the jury-assignment admin UI to pick judges by name.
 */
export async function listJudgesFn(deps: {
  participantDirectory: ParticipantDirectory;
}): Promise<JudgeSummary[]> {
  const users = await deps.participantDirectory.listByScope("manage:scores");
  return users
    .map((u) => ({
      subject: u.id,
      name: u.name,
      email: u.email,
      username: u.username,
    }))
    .sort((a, b) =>
      (a.name ?? a.username ?? a.subject).localeCompare(
        b.name ?? b.username ?? b.subject,
      ),
    );
}
