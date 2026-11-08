import type { ParticipantResultDto, ScopeResultsDto } from "@/core/entities";

/** One place in the ranking: a participant, or a whole Participant group. */
export interface RankingRow {
  /** The participant's result, or the group's (every member has the same). */
  result: ParticipantResultDto;
  /** A group category's group, with its members' codes; null otherwise. */
  group: { id: string; name: string; codes: string[] } | null;
}

/**
 * The ranking's rows: in a group category one per group (its first member's
 * result stands for it, as every member's is the same), elsewhere one per
 * participant.
 */
export function rankingRows(
  data: Pick<ScopeResultsDto, "results" | "registrations"> & {
    groups?: ScopeResultsDto["groups"];
  },
): RankingRow[] {
  const groups = data.groups ?? [];
  if (groups.length === 0) {
    return data.results.participants.map((result) => ({ result, group: null }));
  }
  const codeOf = new Map(data.registrations.map((r) => [r.id, r.code]));
  const byCode = (a: string, b: string) =>
    (codeOf.get(a) ?? a).localeCompare(codeOf.get(b) ?? b, "bg", { numeric: true });
  const groupOf = new Map<string, ScopeResultsDto["groups"][number]>();
  for (const group of groups) {
    for (const id of group.registrationIds) groupOf.set(id, group);
  }
  const result = new Map(data.results.participants.map((p) => [p.registrationId, p]));
  const rows: RankingRow[] = [];
  const done = new Set<string>();
  for (const participant of data.results.participants) {
    const group = groupOf.get(participant.registrationId);
    if (!group) {
      rows.push({ result: participant, group: null });
      continue;
    }
    if (done.has(group.id)) continue;
    done.add(group.id);
    const members = [...group.registrationIds].sort(byCode);
    rows.push({
      result: result.get(members[0]!) ?? participant,
      group: {
        id: group.id,
        name: group.name,
        codes: members.map((id) => codeOf.get(id) ?? id),
      },
    });
  }
  return rows;
}
