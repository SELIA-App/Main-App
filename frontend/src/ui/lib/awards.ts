import type { CategoryResultsDto, ParticipantResultDto } from "@/core/entities";

/** Places shown when a scope has no Top-N set. */
export const DEFAULT_AWARD_PLACES = 10;

/**
 * Who is called up at the awards, best place first: the scope's Top-N
 * qualifiers, or, with no Top-N, the first 10 places. Places are dense, so a
 * Duplicate at the cutoff is included.
 */
export function awardees(results: CategoryResultsDto): ParticipantResultDto[] {
  const topN = new Set(results.topNRegistrationIds);
  const chosen =
    topN.size > 0
      ? results.ranking.filter((p) => topN.has(p.registrationId))
      : results.ranking.filter(
          (p) => p.rank !== null && p.rank <= DEFAULT_AWARD_PLACES,
        );
  return [...chosen].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
}

/**
 * A stable shuffle for calling the awardees up in random order: the same seed
 * gives the same order, so a re-render doesn't reshuffle the list being read.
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
