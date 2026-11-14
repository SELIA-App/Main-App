import type { ParticipantResultDto } from "@/core/entities";
import { rankingRows } from "./rankingRows.ts";
import { tieGroups, tieKey } from "./scoringBoard.ts";

/** Places shown when a scope has no Top-N set. */
export const DEFAULT_AWARD_PLACES = 10;

type AwardsData = Parameters<typeof rankingRows>[0] & {
  results: { topNRegistrationIds: string[] };
};

/** One awardee called up on stage: a participant, or a whole Participant group. */
export interface Awardee {
  /** The registration id, or the group's id. */
  key: string;
  rank: number | null;
  /** The participant's result, or the group's (every member has the same). */
  result: ParticipantResultDto;
  /** A group category's group; null for a single participant. */
  group: { id: string; name: string } | null;
  /** Registration ids to read out: the participant, or the group's members by code. */
  memberIds: string[];
}

/** Every unit of a scope that has a place: groups as one, groups awaiting a fix left out. */
function units(data: AwardsData): Awardee[] {
  const codeOf = new Map(data.registrations.map((r) => [r.id, r.code]));
  const byCode = (a: string, b: string) =>
    (codeOf.get(a) ?? a).localeCompare(codeOf.get(b) ?? b, "bg", { numeric: true });
  const groupById = new Map((data.groups ?? []).map((g) => [g.id, g]));
  return rankingRows(data).map((row) => {
    const group = row.group ? groupById.get(row.group.id) : undefined;
    return row.group && group
      ? {
          key: group.id,
          rank: row.result.rank,
          result: row.result,
          group: { id: group.id, name: row.group.name },
          memberIds: [...group.registrationIds].sort(byCode),
        }
      : {
          key: row.result.registrationId,
          rank: row.result.rank,
          result: row.result,
          group: null,
          memberIds: [row.result.registrationId],
        };
  });
}

/**
 * Who is called up at the awards, best place first: the scope's Top-N
 * qualifiers, or, with no Top-N, the first 10 places. A group is one awardee
 * and one place. Places skip after a tie (1, 1, 3), so a tie at the tenth place is included
 * and the list may be shorter than 10.
 * Groups awaiting a fix („Няма да дойде“) are not among them.
 */
export function awardees(data: AwardsData): Awardee[] {
  const topN = new Set(data.results.topNRegistrationIds);
  const all = units(data);
  const chosen =
    topN.size > 0
      ? all.filter((u) => u.memberIds.some((id) => topN.has(id)))
      : all.filter((u) => u.rank !== null && u.rank <= DEFAULT_AWARD_PLACES);
  return [...chosen].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
}

/**
 * Duplicates of the scope: awardee key to the tint index of `TIE_COLORS`, as
 * on the ranking. Counted per group, not per member.
 */
export function awardeeTies(data: AwardsData): Map<string, number> {
  const official = units(data).filter((u) => u.result.status === "official");
  const ties = tieGroups(official.map((u) => u.result));
  const out = new Map<string, number>();
  for (const u of official) {
    const index = ties.get(tieKey(u.result.total));
    if (index !== undefined) out.set(u.key, index);
  }
  return out;
}

/** Who accompanies an awardee: the kind of guardian and two names. */
export interface AwardGuardian {
  type: "teacher" | "parent" | "other";
  name: string;
}

/**
 * The guardians of an awardee's members, each once (the same kind and name,
 * ignoring case and spacing), in the members' order; the members with none
 * are skipped.
 */
export function uniqueGuardians(
  guardians: (AwardGuardian | null | undefined)[],
): AwardGuardian[] {
  const seen = new Set<string>();
  const out: AwardGuardian[] = [];
  for (const guardian of guardians) {
    if (!guardian) continue;
    const key = `${guardian.type}:${guardian.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("bg")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(guardian);
  }
  return out;
}

/** Main categories first, additional ones after, each keeping its own order. */
export function inAwardOrder<T extends { additionalOnly?: boolean }>(
  categories: T[],
): T[] {
  return [
    ...categories.filter((c) => !c.additionalOnly),
    ...categories.filter((c) => c.additionalOnly),
  ];
}

/**
 * A stable shuffle for calling the awardees up in random order: the same seed
 * gives the same order, so a re-render doesn't reshuffle the list being read.
 * Awardees are whole units, so a group is never split.
 */
export function shuffled<T>(items: T[], seed: number): T[] {
  let state = seed >>> 0;
  // mulberry32
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Best place first, as „Подреди“ shows them (ties in any order). */
function inPlaceOrder(items: { rank: number | null }[]): boolean {
  return items.every(
    (item, i) => i === 0 || (items[i - 1]!.rank ?? Infinity) <= (item.rank ?? Infinity),
  );
}

/**
 * The awardees for „Разбъркай“: a stable shuffle that never reads as the
 * places in order (swapping only tied awardees would), so the hall can't tell
 * who won from the order. Only when everyone shares one place is any order
 * the places' order.
 */
export function shuffledAwardees<T extends { rank: number | null }>(
  items: T[],
  seed: number,
): T[] {
  for (let attempt = 0; attempt < 20; attempt++) {
    const out = shuffled(items, seed + attempt);
    if (!inPlaceOrder(out)) return out;
  }
  // Still in order (or one place for all): reversed, worst place first.
  return [...items].reverse();
}
