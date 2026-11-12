import type {
  CategoryResults,
  ComputeResultsInput,
  EngineScore,
  ParticipantResult,
} from "../../core";

/** Round to 2 decimal places (the canonical scoring precision). */
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * The single source of truth for competition results.
 *
 * Rules (locked):
 *  - Only `is_finished` scores count.
 *  - Eligible jury for a participant = jury who finished ALL jury criteria; every
 *    criterion is then averaged over that same set (consistent denominator).
 *  - Jury total = sum of per-criterion averages (also split by phase for display).
 *  - External total = sum of automatic-criterion scores (one finished row each;
 *    max is taken defensively if duplicates slip in).
 *  - Total = round(juryTotal + externalTotal, 2).
 *  - A result is official when `eligibleJury >= maxExaminers` (or, for
 *    automatic-only scopes, when every automatic criterion has a score).
 *  - Places skip after a tie (1, 1, 3), over official participants. In a group
 *    category (`groupOf`) places count groups, not members: members share their
 *    group's total and place. A group awaiting a fix (`noPlaceRegistrationIds`)
 *    has no place and does not use one.
 *  - Top-N is tie-inclusive by total (not by place), and in a group category
 *    counts groups.
 *  - When `rankingRegistrationIds` restricts the ranking (a Top-N-only phase is
 *    current or later), the participants outside it are still ranked: only the
 *    criteria in `nonQualifiedCriterionIds` (the phases they took part in)
 *    count for their eligibility, averages and total, and they are placed after
 *    all the qualified, the places continuing.
 *
 * Pure and I/O-free: the app layer loads the inputs from repositories.
 */
export function computeCategoryResults(
  input: ComputeResultsInput,
): CategoryResults {
  const { registrationIds, criteria, scores, maxExaminers } = input;
  const topN = input.topN ?? null;
  const rankingRegistrationIds = input.rankingRegistrationIds
    ? new Set(input.rankingRegistrationIds)
    : null;

  // Those outside the frozen pool took part only in the earlier phases.
  const nonQualifiedIds = input.nonQualifiedCriterionIds
    ? new Set(input.nonQualifiedCriterionIds)
    : null;
  const nonQualifiedCriteria = nonQualifiedIds
    ? criteria.filter((c) => nonQualifiedIds.has(c.id))
    : criteria;

  const finishedByRegistration = new Map<string, EngineScore[]>();
  for (const s of scores) {
    if (!s.isFinished) continue;
    const list = finishedByRegistration.get(s.registrationId);
    if (list) list.push(s);
    else finishedByRegistration.set(s.registrationId, [s]);
  }

  const participants: ParticipantResult[] = registrationIds.map((rid) => {
    const required =
      rankingRegistrationIds && !rankingRegistrationIds.has(rid)
        ? nonQualifiedCriteria
        : criteria;
    const juryCriteria = required.filter((c) => !c.isAutomatic);
    const automaticCriteria = required.filter((c) => c.isAutomatic);
    const juryCriterionIds = juryCriteria.map((c) => c.id);
    const rows = finishedByRegistration.get(rid) ?? [];
    const juryRows = rows.filter((s) => s.source === "jury");
    const externalRows = rows.filter((s) => s.source !== "jury");

    // Eligible jury: those who finished EVERY jury criterion for this participant.
    const finishedByJuror = new Map<string, Set<string>>();
    for (const s of juryRows) {
      const done = finishedByJuror.get(s.jurySubject) ?? new Set<string>();
      done.add(s.criterionId);
      finishedByJuror.set(s.jurySubject, done);
    }
    const eligibleJurors = new Set<string>();
    for (const [subject, done] of finishedByJuror) {
      if (juryCriterionIds.every((cid) => done.has(cid))) {
        eligibleJurors.add(subject);
      }
    }
    const eligibleJuryCount = eligibleJurors.size;

    // Per-criterion average over the eligible jury (same denominator each).
    const criteriaAverages: Record<string, number> = {};
    const phaseTotals: Record<string, number> = {};
    let juryTotal = 0;
    if (eligibleJuryCount > 0) {
      for (const c of juryCriteria) {
        const sum = juryRows
          .filter(
            (s) => s.criterionId === c.id && eligibleJurors.has(s.jurySubject),
          )
          .reduce((acc, s) => acc + s.value, 0);
        const avg = sum / eligibleJuryCount;
        criteriaAverages[c.id] = avg;
        juryTotal += avg;
        const phaseKey = c.phaseId ?? "none";
        phaseTotals[phaseKey] = (phaseTotals[phaseKey] ?? 0) + avg;
      }
    }

    // External total: one finished value per automatic criterion.
    let externalTotal = 0;
    for (const c of automaticCriteria) {
      const values = externalRows
        .filter((s) => s.criterionId === c.id)
        .map((s) => s.value);
      if (values.length > 0) externalTotal += Math.max(...values);
    }

    const total = round2(juryTotal + externalTotal);

    const official =
      juryCriteria.length > 0
        ? eligibleJuryCount >= maxExaminers
        : automaticCriteria.length > 0 &&
          automaticCriteria.every((c) =>
            externalRows.some((s) => s.criterionId === c.id),
          );

    return {
      registrationId: rid,
      criteriaAverages,
      phaseTotals,
      juryTotal: round2(juryTotal),
      externalTotal: round2(externalTotal),
      total,
      eligibleJuryCount,
      status: official ? "official" : "pending",
      rank: null,
    };
  });

  // Places over official participants: the qualified first, then the rest,
  // the places continuing. Ties share a place and the next one skips (1, 1, 3);
  // a group is one unit, whatever its number of members.
  const noPlace = new Set(input.noPlaceRegistrationIds ?? []);
  const official = participants.filter((p) => p.status === "official");
  const eligible = official
    .filter(
      (p) => !rankingRegistrationIds || rankingRegistrationIds.has(p.registrationId),
    )
    .sort((a, b) => b.total - a.total);
  const unqualified = rankingRegistrationIds
    ? official
        .filter((p) => !rankingRegistrationIds.has(p.registrationId))
        .sort((a, b) => b.total - a.total)
    : [];
  // The places skip a group awaiting a fix; Top-N below still counts it.
  const ranking = [...eligible, ...unqualified].filter(
    (p) => !noPlace.has(p.registrationId),
  );
  const unitOf = (id: string) => input.groupOf?.[id] ?? id;
  const placeOfUnit = new Map<string, number>();
  let placedUnits = 0;
  let previous: { total: number; place: number; pool: boolean } | null = null;
  for (const p of ranking) {
    const pool = !rankingRegistrationIds || rankingRegistrationIds.has(p.registrationId);
    const unit = unitOf(p.registrationId);
    let place = placeOfUnit.get(unit);
    if (place === undefined) {
      placedUnits += 1;
      place =
        previous && previous.pool === pool && previous.total === p.total
          ? previous.place
          : placedUnits;
      placeOfUnit.set(unit, place);
      previous = { total: p.total, place, pool };
    }
    p.rank = place;
  }

  // Top-N: everyone whose total is >= the N-th ranked total (tie-inclusive).
  let topNRegistrationIds = input.fixedTopNRegistrationIds ?? [];
  if (
    input.fixedTopNRegistrationIds === undefined &&
    topN != null &&
    topN > 0 &&
    eligible.length > 0
  ) {
    // In a group category the N counts groups: one entry per group.
    const seen = new Set<string>();
    const units = eligible.filter((p) => {
      const key = input.groupOf?.[p.registrationId] ?? p.registrationId;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const cutoff = units[Math.min(topN, units.length) - 1].total;
    topNRegistrationIds = eligible
      .filter((p) => p.total >= cutoff)
      .map((p) => p.registrationId);
  }

  return { participants, ranking, topNRegistrationIds };
}
