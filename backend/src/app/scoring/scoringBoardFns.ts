import type {
  CategoryRepository,
  Criterion,
  CriterionRepository,
  Event,
  EventRepository,
  EventScoringConfigRepository,
  JuryAssignment,
  JuryAssignmentRepository,
  ParticipantDirectory,
  PhaseRepository,
  Registration,
  RegistrationRepository,
  Score,
  ScoreRepository,
  ScoreSubmitItem,
  SubcategoryRepository,
} from "../../core";
import { mapConcurrent } from "../shared/mapConcurrent";
import { computeCategoryResults } from "./computeCategoryResults";
import { CancelledRegistrationImmutableError } from "../registration/updateRegistrationFn";
import {
  RegistrationNotFoundError,
  RegistrationNotScorableError,
  ScoreValidationError,
  ScoringAccessError,
} from "./juryScoringFns";
import {
  assertScoringWindowOpen,
  ScoringWindowClosedError,
  scoringWindowState,
  type ScoringWindowState,
} from "./scoringWindow";
import { getTopNQualification } from "./topNQualification";

interface Deps {
  eventRepository: EventRepository;
  phaseRepository: PhaseRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  criterionRepository: CriterionRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
  juryAssignmentRepository: JuryAssignmentRepository;
  registrationRepository: RegistrationRepository;
  scoreRepository: ScoreRepository;
  participantDirectory: ParticipantDirectory;
}

/** Where a juror stands on a participant: nothing, a draft, or finished. */
export type ScoringState = "todo" | "draft" | "finished";

/** Who is looking: a jury member (by subject) and/or an organizer. */
export interface ScoringViewer {
  subject: string;
  /** `scoring:admin` — sees every category, every juror, and may correct scores. */
  isAdmin: boolean;
  now: Date;
}

// --- Overview: which event the scoring module is about ------------------------

export interface ScoringEventSummary {
  id: string;
  name: string;
  shortName: string;
  startsAt: Date | null;
  endsAt: Date | null;
  currentPhaseName: string | null;
}

export interface ScoringBoardScope {
  categoryId: string;
  categoryName: string;
  subcategoryId: string | null;
  subcategoryName: string | null;
}

export interface ScoringOverview {
  /** `none`: the viewer has no event to score at all. */
  window: ScoringWindowState | "none";
  event: ScoringEventSummary | null;
  isAdmin: boolean;
  /** The tabs: the viewer's assignments, or every scored category for an admin. */
  scopes: ScoringBoardScope[];
}

/**
 * The event the module shows: the one running now (earliest start wins if
 * several overlap), else the next one to start, else the last one that ended.
 * Events without both dates are ignored.
 */
export function pickScoringEvent(
  events: Event[],
  now: Date,
): { event: Event; window: ScoringWindowState } | null {
  const dated = events.filter((e) => e.startsAt && e.endsAt);
  const byStart = (a: Event, b: Event) =>
    a.startsAt!.getTime() - b.startsAt!.getTime();

  const active = dated
    .filter((e) => scoringWindowState(e, now) === "active")
    .sort(byStart);
  if (active.length > 0) return { event: active[0], window: "active" };

  const upcoming = dated
    .filter((e) => scoringWindowState(e, now) === "not_started")
    .sort(byStart);
  if (upcoming.length > 0) return { event: upcoming[0], window: "not_started" };

  const ended = dated
    .filter((e) => scoringWindowState(e, now) === "ended")
    .sort((a, b) => b.endsAt!.getTime() - a.endsAt!.getTime());
  if (ended.length > 0) return { event: ended[0], window: "ended" };

  return null;
}

export async function getScoringOverviewFn(
  viewer: ScoringViewer,
  deps: Deps,
): Promise<ScoringOverview> {
  const assignments = await deps.juryAssignmentRepository.listBySubject(
    viewer.subject,
  );
  const events = viewer.isAdmin
    ? await deps.eventRepository.getAll()
    : (
        await Promise.all(
          [...new Set(assignments.map((a) => a.eventId))].map((id) =>
            deps.eventRepository.get(id),
          ),
        )
      ).filter((e): e is Event => e !== null);

  const picked = pickScoringEvent(events, viewer.now);
  if (!picked) {
    return { window: "none", event: null, isAdmin: viewer.isAdmin, scopes: [] };
  }
  const { event, window } = picked;
  const currentPhase = event.currentPhaseId
    ? await deps.phaseRepository.get(event.currentPhaseId)
    : null;
  const summary: ScoringEventSummary = {
    id: event.id,
    name: event.name,
    shortName: event.shortName,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    currentPhaseName: currentPhase?.name ?? null,
  };

  let scopes: ScoringBoardScope[] = [];
  if (viewer.isAdmin) {
    const categories = await deps.categoryRepository.listByEvent(event.id);
    for (const category of categories) {
      const criteria = await deps.criterionRepository.listByEventCategory(
        event.id,
        category.id,
      );
      if (criteria.length === 0) continue;
      scopes.push({
        categoryId: category.id,
        categoryName: category.name,
        subcategoryId: null,
        subcategoryName: null,
      });
    }
  } else if (window === "active") {
    const seen = new Set<string>();
    for (const a of assignments.filter((a) => a.eventId === event.id)) {
      const key = `${a.categoryId}:${a.subcategoryId ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const category = await deps.categoryRepository.get(a.categoryId);
      const subcategory = a.subcategoryId
        ? await deps.subcategoryRepository.get(a.subcategoryId)
        : null;
      scopes.push({
        categoryId: a.categoryId,
        categoryName: category?.name ?? "",
        subcategoryId: a.subcategoryId,
        subcategoryName: subcategory?.name ?? null,
      });
    }
    scopes = scopes.sort(
      (a, b) =>
        a.categoryName.localeCompare(b.categoryName, "bg") ||
        (a.subcategoryName ?? "").localeCompare(b.subcategoryName ?? "", "bg"),
    );
  }

  return { window, event: summary, isAdmin: viewer.isAdmin, scopes };
}

// --- Board: every participant in one scope ------------------------------------

export interface ScoringBoardCriterion {
  id: string;
  name: string;
  maxPoints: number;
}

export interface ScoringBoardJuror {
  subject: string;
  state: ScoringState;
  /** criterionId -> value (drafts included). */
  scores: Record<string, number>;
  total: number | null;
}

export interface ScoringBoardParticipant {
  registrationId: string;
  code: string;
  firstName: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  turnedIn: boolean;
  pointStep: number;
  /** The jury criteria that apply to this participant for the viewer. */
  criterionIds: string[];
  /** The viewer's own values/state; null when the viewer is not assigned. */
  myScores: Record<string, number> | null;
  myTotal: number | null;
  myState: ScoringState | null;
  /** Average per jury criterion over the finished jurors (admin only). */
  criteriaAverages: Record<string, number> | null;
  juryTotal: number;
  externalTotal: number;
  total: number;
  finishedJurors: number;
  maxExaminers: number;
  capacityReached: boolean;
  /** Every assigned or scoring juror (admin only). */
  jurors: ScoringBoardJuror[] | null;
}

export interface ScoringBoard {
  scope: ScoringBoardScope & { eventId: string };
  isAdmin: boolean;
  /** The viewer has an assignment here, so may score (and mark work turned in). */
  canScore: boolean;
  /** Column order: every jury criterion any listed participant uses. */
  criteria: ScoringBoardCriterion[];
  hasAutomatic: boolean;
  /** The current phase is Top-N-only: only the qualifiers are listed. */
  topNRestricted: boolean;
  participants: ScoringBoardParticipant[];
}

const covers = (
  a: JuryAssignment,
  categoryId: string,
  subcategoryId: string | null,
) =>
  a.categoryId === categoryId &&
  (a.subcategoryId === null || a.subcategoryId === subcategoryId);

/** Jury criteria for a registration: subcategory criteria override the category's. */
function juryCriteriaFor(all: Criterion[], subcategoryId: string | null) {
  const jury = all.filter((c) => !c.isAutomatic);
  if (subcategoryId) {
    const sub = jury.filter((c) => c.subcategoryId === subcategoryId);
    if (sub.length > 0) return sub;
  }
  return jury.filter((c) => c.subcategoryId === null);
}

function automaticCriteriaFor(all: Criterion[], subcategoryId: string | null) {
  const auto = all.filter((c) => c.isAutomatic);
  if (subcategoryId) {
    const sub = auto.filter((c) => c.subcategoryId === subcategoryId);
    if (sub.length > 0) return sub;
  }
  return auto.filter((c) => c.subcategoryId === null);
}

/** Limits criteria to the phases a juror's matching assignments cover. */
function forAssignmentPhases(
  criteria: Criterion[],
  assignments: JuryAssignment[],
) {
  if (assignments.some((a) => a.phaseId === null)) return criteria;
  const phaseIds = new Set(assignments.map((a) => a.phaseId));
  return criteria.filter((c) => c.phaseId !== null && phaseIds.has(c.phaseId));
}

function stateOf(scores: Score[], criterionIds: string[]): ScoringState {
  if (scores.length === 0) return "todo";
  const finished = new Set(
    scores.filter((s) => s.isFinished).map((s) => s.criterionId),
  );
  return criterionIds.length > 0 && criterionIds.every((id) => finished.has(id))
    ? "finished"
    : "draft";
}

function finishedJurorCount(scores: Score[], criterionIds: string[]): number {
  if (criterionIds.length === 0) return 0;
  const byJuror = new Map<string, Score[]>();
  for (const s of scores) {
    if (s.source !== "jury") continue;
    byJuror.set(s.jurySubject, [...(byJuror.get(s.jurySubject) ?? []), s]);
  }
  return [...byJuror.values()].filter(
    (rows) => stateOf(rows, criterionIds) === "finished",
  ).length;
}

const sum = (values: number[]) => values.reduce((acc, v) => acc + v, 0);

/**
 * The scoring table for one scope (a category, or one of its subcategories):
 * every registered participant with code and first name, the viewer's own
 * scores, the jury averages and totals. Jurors see it only while the event
 * runs and only for a scope they are assigned to; organizers always, with
 * per-criterion averages and every juror's scores.
 */
export async function getScoringBoardFn(
  payload: {
    eventId: string;
    categoryId: string;
    subcategoryId: string | null;
  },
  viewer: ScoringViewer,
  deps: Deps,
): Promise<ScoringBoard> {
  const { eventId, categoryId, subcategoryId } = payload;
  const event = await deps.eventRepository.get(eventId);
  if (!event) throw new ScoringAccessError();

  const myAssignments = (
    await deps.juryAssignmentRepository.listByJury(eventId, viewer.subject)
  ).filter((a) => a.categoryId === categoryId);
  const canScore = myAssignments.some(
    (a) => a.subcategoryId === null || a.subcategoryId === subcategoryId,
  );
  if (!viewer.isAdmin) {
    if (!canScore) throw new ScoringAccessError();
    if (scoringWindowState(event, viewer.now) !== "active") {
      throw new ScoringWindowClosedError();
    }
  }

  const category = await deps.categoryRepository.get(categoryId);
  const subcategory = subcategoryId
    ? await deps.subcategoryRepository.get(subcategoryId)
    : null;
  const allCriteria = await deps.criterionRepository.listByEventCategory(
    eventId,
    categoryId,
  );
  const eventAssignments = viewer.isAdmin
    ? await deps.juryAssignmentRepository.listByEvent(eventId)
    : [];

  const registrations = (
    await deps.registrationRepository.listByEvent(eventId)
  ).filter(
    (r) =>
      (r.status === "confirmed" || r.status === "waitlisted") &&
      r.categoryId === categoryId &&
      (subcategoryId === null || r.subcategoryId === subcategoryId) &&
      // A juror assigned to one subcategory sees only that subcategory.
      (viewer.isAdmin ||
        myAssignments.some((a) => covers(a, categoryId, r.subcategoryId))),
  );

  // Each subcategory is scored (criteria, config, Top-N) on its own.
  const groups = new Map<string | null, Registration[]>();
  for (const r of registrations) {
    const key = r.subcategoryId ?? null;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  const scores = await deps.scoreRepository.listByRegistrationIds(
    registrations.map((r) => r.id),
  );
  const scoresByReg = new Map<string, Score[]>();
  for (const s of scores) {
    scoresByReg.set(s.registrationId, [
      ...(scoresByReg.get(s.registrationId) ?? []),
      s,
    ]);
  }

  const shown: { registration: Registration; row: Omit<ScoringBoardParticipant, "code" | "firstName" | "subcategoryName" | "registrationId"> }[] = [];
  const usedCriterionIds = new Set<string>();
  let hasAutomatic = false;
  let topNRestricted = false;

  for (const [groupSubcategoryId, group] of groups) {
    const juryCriteria = juryCriteriaFor(allCriteria, groupSubcategoryId);
    const automaticCriteria = automaticCriteriaFor(
      allCriteria,
      groupSubcategoryId,
    );
    if (automaticCriteria.length > 0) hasAutomatic = true;

    const config =
      (await deps.eventScoringConfigRepository.findScope(
        eventId,
        categoryId,
        groupSubcategoryId,
      )) ??
      (groupSubcategoryId
        ? await deps.eventScoringConfigRepository.findScope(
            eventId,
            categoryId,
            null,
          )
        : null);
    const maxExaminers = config?.maxExaminers ?? 2;
    const pointStep = config?.pointStep ?? 0.5;

    const qualification = await getTopNQualification(
      { eventId, categoryId, subcategoryId: groupSubcategoryId },
      deps,
    );
    if (qualification.restricted) topNRestricted = true;
    const listed = qualification.restricted
      ? group.filter((r) => qualification.registrationIds.has(r.id))
      : group;

    const results = computeCategoryResults({
      registrationIds: listed.map((r) => r.id),
      criteria: [...juryCriteria, ...automaticCriteria].map((c) => ({
        id: c.id,
        phaseId: c.phaseId,
        isAutomatic: c.isAutomatic,
      })),
      scores: listed.flatMap((r) => scoresByReg.get(r.id) ?? []),
      maxExaminers,
    });
    const resultByReg = new Map(
      results.participants.map((p) => [p.registrationId, p]),
    );

    const myCriteria = canScore
      ? forAssignmentPhases(
          juryCriteria,
          myAssignments.filter((a) =>
            covers(a, categoryId, groupSubcategoryId),
          ),
        )
      : [];
    const myCriterionIds = myCriteria.map((c) => c.id);
    const shownCriteria = viewer.isAdmin ? juryCriteria : myCriteria;
    const allJuryIds = juryCriteria.map((c) => c.id);
    for (const c of shownCriteria) usedCriterionIds.add(c.id);

    for (const registration of listed) {
      const regScores = (scoresByReg.get(registration.id) ?? []).filter(
        (s) => s.source === "jury",
      );
      const result = resultByReg.get(registration.id)!;

      let myScores: Record<string, number> | null = null;
      let myState: ScoringState | null = null;
      let myTotal: number | null = null;
      if (canScore) {
        const mine = regScores.filter(
          (s) =>
            s.jurySubject === viewer.subject &&
            myCriterionIds.includes(s.criterionId),
        );
        myScores = Object.fromEntries(mine.map((s) => [s.criterionId, s.value]));
        myState = stateOf(mine, myCriterionIds);
        myTotal = mine.length > 0 ? sum(mine.map((s) => s.value)) : null;
      }

      let jurors: ScoringBoardJuror[] | null = null;
      if (viewer.isAdmin) {
        const subjects = new Set<string>([
          ...eventAssignments
            .filter((a) => covers(a, categoryId, registration.subcategoryId))
            .map((a) => a.jurySubject),
          ...regScores.map((s) => s.jurySubject),
        ]);
        jurors = [...subjects].map((subject) => {
          const rows = regScores.filter(
            (s) =>
              s.jurySubject === subject && allJuryIds.includes(s.criterionId),
          );
          return {
            subject,
            state: stateOf(rows, allJuryIds),
            scores: Object.fromEntries(rows.map((s) => [s.criterionId, s.value])),
            total: rows.length > 0 ? sum(rows.map((s) => s.value)) : null,
          };
        });
      }

      const capacityIds = canScore && !viewer.isAdmin ? myCriterionIds : allJuryIds;
      const finishedJurors = finishedJurorCount(regScores, capacityIds);
      shown.push({
        registration,
        row: {
          subcategoryId: registration.subcategoryId ?? null,
          turnedIn: registration.turnedInAt !== null,
          pointStep,
          criterionIds: shownCriteria.map((c) => c.id),
          myScores,
          myTotal,
          myState,
          criteriaAverages: viewer.isAdmin ? result.criteriaAverages : null,
          juryTotal: result.juryTotal,
          externalTotal: result.externalTotal,
          total: result.total,
          finishedJurors,
          maxExaminers,
          capacityReached:
            myState !== "finished" &&
            maxExaminers > 0 &&
            finishedJurors >= maxExaminers,
          jurors,
        },
      });
    }
  }

  // First names come from the identity provider (Logto).
  const subjects = [...new Set(shown.map((s) => s.registration.logtoSubject))];
  await deps.participantDirectory.ensureAllIds(subjects);
  const givenNames = new Map(
    await mapConcurrent(subjects, 10, async (subject) => {
      const profile = await deps.participantDirectory
        .findById(subject)
        .catch(() => null);
      return [subject, profile?.givenName ?? null] as const;
    }),
  );
  const subcategoryNames = new Map<string, string | null>();
  for (const id of new Set(
    shown.map((s) => s.registration.subcategoryId).filter(Boolean),
  )) {
    subcategoryNames.set(
      id!,
      (await deps.subcategoryRepository.get(id!))?.name ?? null,
    );
  }

  return {
    scope: {
      eventId,
      categoryId,
      categoryName: category?.name ?? "",
      subcategoryId,
      subcategoryName: subcategory?.name ?? null,
    },
    isAdmin: viewer.isAdmin,
    canScore,
    criteria: allCriteria
      .filter((c) => usedCriterionIds.has(c.id))
      .sort((a, b) => a.position - b.position)
      .map((c) => ({ id: c.id, name: c.name, maxPoints: c.maxPoints })),
    hasAutomatic,
    topNRestricted,
    participants: shown
      .map(({ registration, row }) => ({
        registrationId: registration.id,
        code: registration.code,
        firstName: givenNames.get(registration.logtoSubject) ?? null,
        subcategoryName: registration.subcategoryId
          ? (subcategoryNames.get(registration.subcategoryId) ?? null)
          : null,
        ...row,
      }))
      .sort((a, b) => a.code.localeCompare(b.code, "bg", { numeric: true })),
  };
}

// --- Board actions --------------------------------------------------------------

/**
 * A juror marks a participant's work as turned in from the scoring table, so
 * they can score someone the submission desk missed. Only forward (clearing
 * stays with `scoring:turn-in`), only within the juror's assignment, and only
 * while the event runs. `changed` is false when it was already turned in.
 */
export async function markTurnedInByJuryFn(
  payload: { registrationId: string },
  viewer: ScoringViewer,
  deps: Pick<
    Deps,
    "registrationRepository" | "juryAssignmentRepository" | "eventRepository"
  >,
): Promise<{ registration: Registration; changed: boolean }> {
  const registration = await deps.registrationRepository.get(
    payload.registrationId,
  );
  if (!registration) throw new RegistrationNotFoundError();
  if (
    registration.status === "cancelled_by_participant" ||
    registration.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  if (!registration.categoryId) throw new RegistrationNotScorableError();
  const assignments = await deps.juryAssignmentRepository.listByJury(
    registration.eventId,
    viewer.subject,
  );
  if (
    !assignments.some((a) =>
      covers(a, registration.categoryId!, registration.subcategoryId ?? null),
    )
  ) {
    throw new ScoringAccessError();
  }
  assertScoringWindowOpen(
    await deps.eventRepository.get(registration.eventId),
    viewer.now,
  );
  if (registration.turnedInAt !== null) {
    return { registration, changed: false };
  }
  const updated = await deps.registrationRepository.update(registration.id, {
    turnedInAt: viewer.now,
  });
  return { registration: updated ?? registration, changed: true };
}

/**
 * An organizer corrects a juror's existing scores. Only values the juror has
 * already entered can be changed (an organizer never scores on a juror's
 * behalf), each is validated like a juror's own, and the draft/finished state
 * is kept. Not bound to the event's run.
 */
export async function correctJurorScoresFn(
  payload: {
    registrationId: string;
    jurySubject: string;
    items: ScoreSubmitItem[];
  },
  deps: Pick<
    Deps,
    | "registrationRepository"
    | "criterionRepository"
    | "eventScoringConfigRepository"
    | "scoreRepository"
  >,
): Promise<{ scores: Score[]; changed: boolean }> {
  const registration = await deps.registrationRepository.get(
    payload.registrationId,
  );
  if (!registration) throw new RegistrationNotFoundError();
  if (!registration.categoryId) throw new RegistrationNotScorableError();
  const subcategoryId = registration.subcategoryId ?? null;

  const criteria = juryCriteriaFor(
    await deps.criterionRepository.listByEventCategory(
      registration.eventId,
      registration.categoryId,
    ),
    subcategoryId,
  );
  const config =
    (await deps.eventScoringConfigRepository.findScope(
      registration.eventId,
      registration.categoryId,
      subcategoryId,
    )) ??
    (subcategoryId
      ? await deps.eventScoringConfigRepository.findScope(
          registration.eventId,
          registration.categoryId,
          null,
        )
      : null);
  const pointStep = config?.pointStep ?? 0.5;

  const existing = new Map(
    (await deps.scoreRepository.listByRegistration(registration.id))
      .filter((s) => s.jurySubject === payload.jurySubject && s.source === "jury")
      .map((s) => [s.criterionId, s]),
  );
  const byId = new Map(criteria.map((c) => [c.id, c]));
  for (const item of payload.items) {
    const criterion = byId.get(item.criterionId);
    if (!criterion) {
      throw new ScoreValidationError(
        `Критерият ${item.criterionId} не се отнася за този участник`,
      );
    }
    if (!existing.has(item.criterionId)) {
      throw new ScoreValidationError(
        `Журито все още няма оценка за „${criterion.name}“`,
      );
    }
    if (item.value < 0 || item.value > criterion.maxPoints) {
      throw new ScoreValidationError(
        `Оценката за „${criterion.name}“ трябва да е между 0 и ${criterion.maxPoints}`,
      );
    }
    if (pointStep > 0) {
      const steps = item.value / pointStep;
      if (Math.abs(steps - Math.round(steps)) >= 1e-9) {
        throw new ScoreValidationError(
          `Оценката за „${criterion.name}“ трябва да е кратна на ${pointStep}`,
        );
      }
    }
  }

  const scores: Score[] = [];
  let changed = false;
  for (const item of payload.items) {
    const current = existing.get(item.criterionId)!;
    if (current.value === item.value) {
      scores.push(current);
      continue;
    }
    changed = true;
    scores.push(
      await deps.scoreRepository.upsertScore({
        registrationId: registration.id,
        criterionId: item.criterionId,
        jurySubject: payload.jurySubject,
        value: item.value,
        isFinished: current.isFinished,
        source: "jury",
      }),
    );
  }
  return { scores, changed };
}
