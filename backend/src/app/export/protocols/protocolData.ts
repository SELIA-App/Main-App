import type { CategoryResults, Criterion, ParticipantResult } from "../../../core";

/**
 * The data a Protocol (GLOSSARY.md) is filled with, per category + age group.
 * Built by `buildScopeProtocolData` (pure) from what `loadProtocolData` reads;
 * the template filler only formats it.
 */

export interface ProtocolScopeRef {
  categoryId: string;
  subcategoryId: string | null;
}

export interface ProtocolScopeInfo extends ProtocolScopeRef {
  categoryName: string;
  subcategoryName: string | null;
  isGroup: boolean;
}

/** Who a row is about: everything the participant markers show. */
export interface ParticipantInfo {
  registrationId: string;
  /** The registration's code (shown as 123); text. */
  code: string;
  fullName: string;
  /** Given name, the father's name shortened to its initial, family name. */
  abbreviatedName: string;
  schoolFullName: string;
  /** The school's short name, or its full name when it has none. */
  schoolShortName: string;
  schoolSettlement: string;
  participantSettlement: string;
  grade: number | null;
  /** A group category's Participant group; empty otherwise. */
  groupName: string;
}

export interface ProtocolCriterion {
  id: string;
  name: string;
  maxPoints: number;
}

/** Why a result has no place yet („В очакване“). */
export type PendingReason =
  /** Fewer jurors finished every criterion than the scope needs. */
  | { kind: "jury"; finished: number; needed: number }
  /** No jury criteria, and an automatic criterion has no points yet. */
  | { kind: "automatic" }
  /** A member of the group is marked „Няма да дойде“. */
  | { kind: "group_not_coming" };

/** A row of „Публичен“ / „Общ“: averages over the eligible jurors. */
export interface ResultRow {
  participant: ParticipantInfo;
  /** 1, 1, 3; null for a pending result. */
  place: number | null;
  /** Set exactly when the row is pending. */
  pendingReason: PendingReason | null;
  /** Average per criterion; a criterion missing here has no points yet. */
  criteria: Record<string, number>;
  jurySum: number;
  automaticSum: number;
  total: number;
}

/** A row of one juror's „Жури“ sheet: only that juror's points. */
export interface JurorRow {
  participant: ParticipantInfo;
  /** The juror's own place (1, 1, 3) among the participants they finished. */
  place: number;
  points: Record<string, number>;
  result: number;
}

export interface JurorProtocol {
  subject: string;
  name: string;
  rows: JurorRow[];
}

export interface ScopeProtocolData {
  scope: ProtocolScopeInfo;
  /** Non-automatic criteria, by phase order then position. */
  criteria: ProtocolCriterion[];
  ranked: ResultRow[];
  /** „В очакване“: no place, current points. */
  pending: ResultRow[];
  /**
   * The rows of „Публичен“ and „Общ“: everyone with points, ranked or pending,
   * by total (highest first); the absent follow them.
   */
  results: ResultRow[];
  /** „Не се явил“. */
  absent: ParticipantInfo[];
  /** Every juror of the scope, alphabetically; one with nothing finished has no rows. */
  jurors: JurorProtocol[];
  /** (juror, participant) pairs with a score still in draft. */
  unfinishedDraftCount: number;
  /** The event has no current phase while a Top-N-only phase applies to this scope. */
  topNWithoutCurrentPhase: boolean;
}

/** A registration of the scope that may turn out absent. */
export interface AbsentCandidate {
  registrationId: string;
  turnedIn: boolean;
  /** Marked „Няма да дойде“. */
  notComing: boolean;
}

export interface JuryScoreInput {
  registrationId: string;
  criterionId: string;
  jurySubject: string;
  value: number;
  isFinished: boolean;
}

export interface BuildScopeProtocolInput {
  scope: ProtocolScopeInfo;
  /** Every criterion of the scope (automatic ones are left out here). */
  criteria: Criterion[];
  /** Phase id → order, for ordering the criteria. */
  phaseOrder: Map<string, number>;
  results: CategoryResults;
  participants: Map<string, ParticipantInfo>;
  /** Registration id → its Participant group id (group categories). */
  groupOf: Record<string, string>;
  absentCandidates: AbsentCandidate[];
  /** Jury scores of the scope's participants (finished or draft). */
  juryScores: JuryScoreInput[];
  /** Jurors assigned to the scope; those with jury scores in it are added. */
  jurorSubjects: string[];
  /** Juror subject → display name (profile name, else username). */
  jurorNames: Map<string, string>;
  topNWithoutCurrentPhase: boolean;
  /** Jurors who must finish a participant before the result is official. */
  maxExaminers: number;
}

/** Round to 2 decimals, as the scoring engine does. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const byName = (a: string, b: string) => a.localeCompare(b, "bg");

/** Places by total, descending: ties share a place and the next one skips (1, 1, 3); a unit (a group) counts once. */
export function placesWithSkips(
  items: { id: string; unit: string; total: number }[],
): Map<string, number> {
  const sorted = [...items].sort((a, b) => b.total - a.total);
  const placeOfUnit = new Map<string, number>();
  const places = new Map<string, number>();
  let units = 0;
  let previous: { total: number; place: number } | null = null;
  for (const item of sorted) {
    let place = placeOfUnit.get(item.unit);
    if (place === undefined) {
      units += 1;
      place = previous && previous.total === item.total ? previous.place : units;
      placeOfUnit.set(item.unit, place);
      previous = { total: item.total, place };
    }
    places.set(item.id, place);
  }
  return places;
}

/** Non-automatic criteria, by phase order (no phase first), then position. */
export function orderedJuryCriteria(
  criteria: Criterion[],
  phaseOrder: Map<string, number>,
): Criterion[] {
  const order = (c: Criterion) =>
    c.phaseId === null
      ? Number.NEGATIVE_INFINITY
      : (phaseOrder.get(c.phaseId) ?? Number.POSITIVE_INFINITY);
  return criteria
    .filter((c) => !c.isAutomatic)
    .sort((a, b) => {
      const byPhase = order(a) - order(b);
      if (byPhase !== 0 && !Number.isNaN(byPhase)) return byPhase;
      return a.position - b.position || byName(a.name, b.name);
    });
}

/**
 * Pure: turns the engine's results and the loaded facts into the rows of one
 * category + age group — ranked, pending, absent and per juror. The engine
 * (`computeCategoryResults`) is not repeated here; places and totals come from
 * its output.
 */
export function buildScopeProtocolData(
  input: BuildScopeProtocolInput,
): ScopeProtocolData {
  const { results, participants, groupOf } = input;
  const criteria = orderedJuryCriteria(input.criteria, input.phaseOrder);
  const info = (id: string): ParticipantInfo =>
    participants.get(id) ?? {
      registrationId: id,
      code: "",
      fullName: "",
      abbreviatedName: "",
      schoolFullName: "",
      schoolShortName: "",
      schoolSettlement: "",
      participantSettlement: "",
      grade: null,
      groupName: "",
    };
  const nameOf = (id: string) => info(id).fullName;
  const sortRows = <T extends { participant: ParticipantInfo }>(rows: T[]) =>
    rows.sort(
      (a, b) =>
        byName(a.participant.groupName, b.participant.groupName) ||
        byName(a.participant.fullName, b.participant.fullName),
    );

  const hasJuryCriteria = criteria.length > 0;
  const pendingReasonOf = (p: ParticipantResult): PendingReason | null =>
    p.rank !== null
      ? null
      : p.status === "official"
        ? { kind: "group_not_coming" }
        : hasJuryCriteria
          ? { kind: "jury", finished: p.eligibleJuryCount, needed: input.maxExaminers }
          : { kind: "automatic" };
  const toRow = (p: ParticipantResult): ResultRow => ({
    participant: info(p.registrationId),
    place: p.rank,
    pendingReason: pendingReasonOf(p),
    criteria: Object.fromEntries(
      Object.entries(p.criteriaAverages).map(([id, v]) => [id, round2(v)]),
    ),
    jurySum: p.juryTotal,
    automaticSum: p.externalTotal,
    total: p.total,
  });

  const placed = results.participants.filter((p) => p.rank !== null);
  const ranked = placed
    .map(toRow)
    .sort(
      (a, b) =>
        (a.place ?? 0) - (b.place ?? 0) ||
        byName(a.participant.groupName, b.participant.groupName) ||
        byName(a.participant.fullName, b.participant.fullName),
    );
  const rankedIds = new Set(placed.map((p) => p.registrationId));

  // Marked „Няма да дойде“ and without a place: absent, not pending.
  const absentIds = new Set(
    input.absentCandidates
      .filter((c) => !c.turnedIn || (c.notComing && !rankedIds.has(c.registrationId)))
      .map((c) => c.registrationId),
  );
  const absent = [...absentIds]
    .map(info)
    .sort((a, b) => byName(a.groupName, b.groupName) || byName(a.fullName, b.fullName));
  const pending = sortRows(
    results.participants
      .filter((p) => p.rank === null && !absentIds.has(p.registrationId))
      .map(toRow),
  );

  // By total; on a tie the placed first, then by group and name, so equal
  // places and a group's members stay together.
  const byTotal = [...ranked, ...pending].sort(
    (a, b) =>
      b.total - a.total ||
      (a.place ?? Number.POSITIVE_INFINITY) - (b.place ?? Number.POSITIVE_INFINITY) ||
      byName(a.participant.groupName, b.participant.groupName) ||
      byName(a.participant.fullName, b.participant.fullName),
  );

  // Jurors.
  const juryCriterionIds = criteria.map((c) => c.id);
  const inScope = new Set(results.participants.map((p) => p.registrationId));
  const requiredOf = new Map<string, string[]>(
    results.participants.map((p) => [
      p.registrationId,
      p.eligibleJuryCount > 0 ? Object.keys(p.criteriaAverages) : juryCriterionIds,
    ]),
  );
  const scores = input.juryScores.filter((s) => inScope.has(s.registrationId));
  const draftPairs = new Set<string>();
  // juror → registration → criterion → value (finished only)
  const finished = new Map<string, Map<string, Map<string, number>>>();
  for (const s of scores) {
    if (!s.isFinished) {
      draftPairs.add(`${s.jurySubject}\u0000${s.registrationId}`);
      continue;
    }
    const byRegistration = finished.get(s.jurySubject) ?? new Map();
    const byCriterion = byRegistration.get(s.registrationId) ?? new Map();
    byCriterion.set(s.criterionId, s.value);
    byRegistration.set(s.registrationId, byCriterion);
    finished.set(s.jurySubject, byRegistration);
  }

  const subjects = new Set([...input.jurorSubjects, ...scores.map((s) => s.jurySubject)]);
  const jurors: JurorProtocol[] = [];
  for (const subject of subjects) {
    const byRegistration = finished.get(subject) ?? new Map<string, Map<string, number>>();
    const drafts: Omit<JurorRow, "place">[] = [];
    for (const [registrationId, values] of byRegistration) {
      const required = requiredOf.get(registrationId) ?? [];
      if (required.length === 0 || !required.every((id) => values.has(id))) continue;
      drafts.push({
        participant: info(registrationId),
        points: Object.fromEntries(values),
        result: round2(required.reduce((sum, id) => sum + (values.get(id) ?? 0), 0)),
      });
    }
    const places = placesWithSkips(
      drafts.map((d) => ({
        id: d.participant.registrationId,
        unit: groupOf[d.participant.registrationId] ?? d.participant.registrationId,
        total: d.result,
      })),
    );
    const rows = drafts
      .map((d) => ({ ...d, place: places.get(d.participant.registrationId)! }))
      .sort(
        (a, b) =>
          a.place - b.place ||
          byName(a.participant.groupName, b.participant.groupName) ||
          byName(nameOf(a.participant.registrationId), nameOf(b.participant.registrationId)),
      );
    jurors.push({ subject, name: input.jurorNames.get(subject) ?? subject, rows });
  }
  jurors.sort((a, b) => byName(a.name, b.name) || byName(a.subject, b.subject));

  return {
    scope: input.scope,
    criteria: criteria.map((c) => ({ id: c.id, name: c.name, maxPoints: c.maxPoints })),
    ranked,
    pending,
    results: byTotal,
    absent,
    jurors,
    unfinishedDraftCount: draftPairs.size,
    topNWithoutCurrentPhase: input.topNWithoutCurrentPhase,
  };
}
