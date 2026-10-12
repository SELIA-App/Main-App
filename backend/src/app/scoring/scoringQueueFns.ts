import type {
  CategoryRepository,
  Criterion,
  CriterionRepository,
  EventRepository,
  EventScoringConfigRepository,
  JuryAssignment,
  JuryAssignmentRepository,
  PhaseRepository,
  RegistrationRepository,
  Score,
  ScoreRepository,
  SubcategoryRepository,
} from "../../core";
import {
  getTopNQualification,
  type TopNQualification,
} from "./topNQualification";

/** Where the caller stands on a participant: nothing, a draft, or finished. */
export type ScoringState = "todo" | "draft" | "finished";

export interface ScoringQueueParticipant {
  registrationId: string;
  code: string;
  categoryId: string | null;
  categoryName: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  state: ScoringState;
  finishedJurors: number;
  maxExaminers: number;
  capacityReached: boolean;
}

export interface ScoringQueueEvent {
  eventId: string;
  eventName: string;
  eventSlug: string;
  currentPhaseId: string | null;
  currentPhaseName: string | null;
  participants: ScoringQueueParticipant[];
}

export interface ScoringQueue {
  events: ScoringQueueEvent[];
}

interface Deps {
  juryAssignmentRepository: JuryAssignmentRepository;
  registrationRepository: RegistrationRepository;
  scoreRepository: ScoreRepository;
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  phaseRepository: PhaseRepository;
  criterionRepository: CriterionRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
}

/** A registration is in a jury member's scope if one of their assignments matches
 * its category and either covers the whole category or its exact subcategory. */
function matches(
  assignments: JuryAssignment[],
  categoryId: string | null,
  subcategoryId: string | null,
): boolean {
  return assignments.some(
    (a) =>
      a.categoryId === categoryId &&
      (a.subcategoryId === null || a.subcategoryId === subcategoryId),
  );
}

function stateOf(myScores: Score[], criterionIds: string[]): ScoringState {
  if (myScores.length === 0) return "todo";
  const finishedIds = new Set(
    myScores
      .filter((score) => score.isFinished)
      .map((score) => score.criterionId),
  );
  return criterionIds.length > 0 &&
    criterionIds.every((id) => finishedIds.has(id))
    ? "finished"
    : "draft";
}

function finishedJurorCount(scores: Score[], criterionIds: string[]): number {
  if (criterionIds.length === 0) return 0;
  const finishedByJuror = new Map<string, Set<string>>();
  for (const score of scores) {
    if (score.source !== "jury" || !score.isFinished) continue;
    const done = finishedByJuror.get(score.jurySubject) ?? new Set<string>();
    done.add(score.criterionId);
    finishedByJuror.set(score.jurySubject, done);
  }
  return [...finishedByJuror.values()].filter((done) =>
    criterionIds.every((id) => done.has(id)),
  ).length;
}

function criteriaForAssignments(
  criteria: Criterion[],
  assignments: JuryAssignment[],
): Criterion[] {
  if (assignments.some((assignment) => assignment.phaseId === null)) {
    return criteria;
  }
  const phaseIds = new Set(assignments.map((assignment) => assignment.phaseId));
  return criteria.filter(
    (criterion) =>
      criterion.phaseId !== null && phaseIds.has(criterion.phaseId),
  );
}

/**
 * The caller's scoring queue: every participant they are assigned to score,
 * grouped by event, annotated with their own progress and the shared examiner
 * completion count. Judges identify participants by code (blind scoring) — no
 * names are resolved here.
 */
export async function getMyScoringQueueFn(
  payload: { jurySubject: string },
  deps: Deps,
): Promise<ScoringQueue> {
  const assignments = await deps.juryAssignmentRepository.listBySubject(
    payload.jurySubject,
  );

  const byEvent = new Map<string, JuryAssignment[]>();
  for (const a of assignments) {
    const list = byEvent.get(a.eventId) ?? [];
    list.push(a);
    byEvent.set(a.eventId, list);
  }

  const categoryNames = new Map<string, string | null>();
  const subcategoryNames = new Map<string, string | null>();
  const events: ScoringQueueEvent[] = [];

  for (const [eventId, group] of byEvent) {
    const event = await deps.eventRepository.get(eventId);
    if (!event) continue;
    const currentPhase = event.currentPhaseId
      ? await deps.phaseRepository.get(event.currentPhaseId)
      : null;

    const registrations =
      await deps.registrationRepository.listByEvent(eventId);
    const inScope = registrations.filter(
      (r) =>
        r.turnedInAt !== null && matches(group, r.categoryId, r.subcategoryId),
    );
    if (inScope.length === 0) continue;

    const scores = await deps.scoreRepository.listByRegistrationIds(
      inScope.map((r) => r.id),
    );
    const scoresByReg = new Map<string, Score[]>();
    for (const s of scores) {
      const list = scoresByReg.get(s.registrationId) ?? [];
      list.push(s);
      scoresByReg.set(s.registrationId, list);
    }

    const participants: ScoringQueueParticipant[] = [];
    const qualificationByScope = new Map<string, TopNQualification>();
    for (const r of inScope) {
      if (r.categoryId) {
        const qualificationKey = `${r.categoryId}:${r.subcategoryId ?? ""}`;
        let qualification = qualificationByScope.get(qualificationKey);
        if (!qualification) {
          qualification = await getTopNQualification(
            {
              eventId,
              categoryId: r.categoryId,
              subcategoryId: r.subcategoryId ?? null,
            },
            deps,
          );
          qualificationByScope.set(qualificationKey, qualification);
        }
        if (
          qualification.restricted &&
          !qualification.registrationIds.has(r.id)
        ) {
          continue;
        }
      }

      const matchingAssignments = group.filter(
        (assignment) =>
          assignment.categoryId === r.categoryId &&
          (assignment.subcategoryId === null ||
            assignment.subcategoryId === r.subcategoryId),
      );
      const allCriteria = r.categoryId
        ? await deps.criterionRepository.listByEventCategory(
            eventId,
            r.categoryId,
          )
        : [];
      let juryCriteria = allCriteria.filter(
        (criterion) =>
          !criterion.isAutomatic && criterion.subcategoryId === null,
      );
      if (r.subcategoryId) {
        const subcategoryCriteria = allCriteria.filter(
          (criterion) =>
            !criterion.isAutomatic &&
            criterion.subcategoryId === r.subcategoryId,
        );
        if (subcategoryCriteria.length > 0) juryCriteria = subcategoryCriteria;
      }
      juryCriteria = criteriaForAssignments(juryCriteria, matchingAssignments);
      const criterionIds = juryCriteria.map((criterion) => criterion.id);

      const exactConfig = r.categoryId
        ? await deps.eventScoringConfigRepository.findScope(
            eventId,
            r.categoryId,
            r.subcategoryId ?? null,
          )
        : null;
      const categoryConfig =
        !exactConfig && r.categoryId && r.subcategoryId
          ? await deps.eventScoringConfigRepository.findScope(
              eventId,
              r.categoryId,
              null,
            )
          : null;
      const maxExaminers = (exactConfig ?? categoryConfig)?.maxExaminers ?? 2;
      const registrationScores = scoresByReg.get(r.id) ?? [];
      const mine = registrationScores.filter(
        (score) =>
          score.jurySubject === payload.jurySubject &&
          score.source === "jury" &&
          criterionIds.includes(score.criterionId),
      );
      const state = stateOf(mine, criterionIds);
      const finishedJurors = finishedJurorCount(
        registrationScores,
        criterionIds,
      );

      let categoryName: string | null = null;
      if (r.categoryId) {
        if (!categoryNames.has(r.categoryId)) {
          const c = await deps.categoryRepository.get(r.categoryId);
          categoryNames.set(r.categoryId, c?.name ?? null);
        }
        categoryName = categoryNames.get(r.categoryId) ?? null;
      }
      let subcategoryName: string | null = null;
      if (r.subcategoryId) {
        if (!subcategoryNames.has(r.subcategoryId)) {
          const s = await deps.subcategoryRepository.get(r.subcategoryId);
          subcategoryNames.set(r.subcategoryId, s?.name ?? null);
        }
        subcategoryName = subcategoryNames.get(r.subcategoryId) ?? null;
      }

      participants.push({
        registrationId: r.id,
        code: r.code,
        categoryId: r.categoryId,
        categoryName,
        subcategoryId: r.subcategoryId,
        subcategoryName,
        state,
        finishedJurors,
        maxExaminers,
        capacityReached:
          state !== "finished" &&
          maxExaminers > 0 &&
          finishedJurors >= maxExaminers,
      });
    }

    events.push({
      eventId,
      eventName: event.name,
      eventSlug: event.slug,
      currentPhaseId: event.currentPhaseId,
      currentPhaseName: currentPhase?.name ?? null,
      participants,
    });
  }

  return { events };
}
