import {
  DomainError,
  type CategoryRepository,
  type Criterion,
  type CriterionRepository,
  type EventScoringConfigRepository,
  type EventRepository,
  type JuryAssignmentRepository,
  type Registration,
  type RegistrationRepository,
  type PhaseRepository,
  type Score,
  type ScoreRepository,
  type ScoreSubmitItem,
} from "../../core";
import { assertScoringWindowOpen } from "./scoringWindow";
import { getTopNQualification } from "./topNQualification";

// --- Errors ------------------------------------------------------------------

export class RegistrationNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Регистрацията не е намерена") {
    super(message);
  }
}

/** The registration has no category, so there is nothing to score against. */
export class RegistrationNotScorableError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Регистрацията няма категория за оценяване") {
    super(message);
  }
}

/** Work must be submitted before any scores can be read or written. */
export class WorkNotTurnedInError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Работата на участника все още не е предадена") {
    super(message);
  }
}

/** The jury member is not assigned to this participant's scope. */
export class ScoringAccessError extends DomainError {
  readonly status = 403 as const;
  constructor(message = "Не сте определени да оценявате този участник") {
    super(message);
  }
}

/** The current phase is Top-N-only and this participant did not qualify. */
export class TopNScoringAccessError extends DomainError {
  readonly status = 403 as const;
  constructor(message = "Участникът не е класиран за текущия Top-N етап") {
    super(message);
  }
}

export class ScoreValidationError extends DomainError {
  readonly status = 400 as const;
  constructor(message: string) {
    super(message);
  }
}

/** Cannot finish: not every applicable criterion has a score yet. */
export class ScoreNotFinishableError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Оценете всички критерии, преди да приключите") {
    super(message);
  }
}

/** The jury member already finished this participant; their scores are locked. */
export class ScoresAlreadyFinishedError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Вече сте приключили оценяването на този участник") {
    super(message);
  }
}

/** The maximum number of examiners have already finished this participant. */
export class MaxExaminersReachedError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Участникът вече е оценен от нужния брой оценители") {
    super(message);
  }
}

// --- Shared dependencies + scope resolution ----------------------------------

interface Deps {
  registrationRepository: RegistrationRepository;
  categoryRepository: CategoryRepository;
  criterionRepository: CriterionRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
  juryAssignmentRepository: JuryAssignmentRepository;
  scoreRepository: ScoreRepository;
  eventRepository: EventRepository;
  phaseRepository: PhaseRepository;
}

interface Scope {
  juryCriteria: Criterion[];
  pointStep: number;
  maxExaminers: number;
}

/** Value lands on the point-step grid (tolerant of float noise). */
function onGrid(value: number, step: number): boolean {
  if (step <= 0) return true;
  const q = value / step;
  return Math.abs(q - Math.round(q)) < 1e-9;
}

/**
 * Resolves the jury criteria + settings for a registration. Subcategory criteria
 * take precedence over category criteria; config falls back category-level.
 */
async function resolveScope(
  registration: Registration,
  deps: Deps,
): Promise<Scope> {
  if (!registration.categoryId) {
    throw new RegistrationNotScorableError();
  }
  const all = (
    await deps.criterionRepository.listByEventCategory(
      registration.eventId, registration.categoryId 
    )
  ).filter((c) => !c.isAutomatic);

  let juryCriteria = all.filter((c) => c.subcategoryId === null);
  if (registration.subcategoryId) {
    const sub = all.filter(
      (c) => c.subcategoryId === registration.subcategoryId,
    );
    if (sub.length > 0) juryCriteria = sub;
  }

  const scoped = await deps.eventScoringConfigRepository.findScope(
    registration.eventId,
    registration.categoryId,
    registration.subcategoryId ?? null,
  );
  const fallback =
    !scoped && registration.subcategoryId
      ? await deps.eventScoringConfigRepository.findScope(
          registration.eventId,
          registration.categoryId,
          null,
        )
      : null;
  const config = scoped ?? fallback;

  return {
    juryCriteria,
    pointStep: config?.pointStep ?? 0.5,
    maxExaminers: config?.maxExaminers ?? 2,
  };
}

async function loadScorable(
  registrationId: string,
  jurySubject: string,
  deps: Deps,
): Promise<{ registration: Registration; scope: Scope }> {
  const registration = await deps.registrationRepository.get(registrationId);
  if (!registration) throw new RegistrationNotFoundError();
  if (registration.turnedInAt === null) throw new WorkNotTurnedInError();

  const assignments = await deps.juryAssignmentRepository.listByJury(
    registration.eventId,
    jurySubject,
  );
  const matchingAssignments = assignments.filter(
    (a) =>
      a.categoryId === registration.categoryId &&
      (a.subcategoryId === null ||
        a.subcategoryId === registration.subcategoryId),
  );
  if (matchingAssignments.length === 0) throw new ScoringAccessError();

  const scope = await resolveScope(registration, deps);
  if (!registration.categoryId) throw new RegistrationNotScorableError();
  const qualification = await getTopNQualification(
    {
      eventId: registration.eventId,
      categoryId: registration.categoryId,
      subcategoryId: registration.subcategoryId ?? null,
    },
    deps,
  );
  if (
    qualification.restricted &&
    !qualification.registrationIds.has(registration.id)
  ) {
    throw new TopNScoringAccessError();
  }
  const coversAllPhases = matchingAssignments.some(
    (assignment) => (assignment.phaseId ?? null) === null,
  );
  if (coversAllPhases) return { registration, scope };

  const phaseIds = new Set(matchingAssignments.map((a) => a.phaseId));
  return {
    registration,
    scope: {
      ...scope,
      juryCriteria: scope.juryCriteria.filter(
        (criterion) =>
          criterion.phaseId !== null && phaseIds.has(criterion.phaseId),
      ),
    },
  };
}

// --- Use cases ---------------------------------------------------------------

export interface ScoringContext {
  criteria: { id: string; name: string; maxPoints: number }[];
  pointStep: number;
  maxExaminers: number;
  myScores: { criterionId: string; value: number; isFinished: boolean }[];
  finishedByMe: boolean;
}

/**
 * Everything a jury member needs to score a participant: the applicable jury
 * criteria (with ids + max), the point step, and their own current values.
 */
export async function getScoringContextFn(
  payload: { registrationId: string; jurySubject: string },
  deps: Deps,
): Promise<ScoringContext> {
  const { scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
  );
  const all = await deps.scoreRepository.listByRegistration(
    payload.registrationId,
  );
  const mine = new Map(
    all
      .filter(
        (s) => s.jurySubject === payload.jurySubject && s.source === "jury",
      )
      .map((s) => [s.criterionId, s]),
  );
  return {
    criteria: scope.juryCriteria.map((c) => ({
      id: c.id,
      name: c.name,
      maxPoints: c.maxPoints,
    })),
    pointStep: scope.pointStep,
    maxExaminers: scope.maxExaminers,
    myScores: scope.juryCriteria.map((c) => {
      const s = mine.get(c.id);
      return {
        criterionId: c.id,
        value: s?.value ?? 0,
        isFinished: s?.isFinished ?? false,
      };
    }),
    finishedByMe:
      scope.juryCriteria.length > 0 &&
      scope.juryCriteria.every((c) => mine.get(c.id)?.isFinished),
  };
}

/** Read the current jury member's own scores for a registration (resume). */
export async function getMyScoresFn(
  payload: { registrationId: string; jurySubject: string },
  deps: Deps,
): Promise<Score[]> {
  const { scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
  );
  const criterionIds = new Set(
    scope.juryCriteria.map((criterion) => criterion.id),
  );
  const scores = await deps.scoreRepository.listByRegistration(
    payload.registrationId,
  );
  return scores.filter(
    (score) =>
      score.jurySubject === payload.jurySubject &&
      criterionIds.has(score.criterionId),
  );
}

/**
 * Save (auto-save) a batch of per-criterion values as draft (`isFinished=false`).
 * Only while the event is running (see `scoringWindow`). Validates every value against its criterion's max and the point-step grid
 * before writing anything. Only values that differ from what is stored are
 * written; `changed` reports whether anything was, so the caller can skip the
 * audit entry for a no-op auto-save.
 */
export async function submitScoresFn(
  payload: {
    registrationId: string;
    jurySubject: string;
    items: ScoreSubmitItem[];
  },
  deps: Deps,
): Promise<{ scores: Score[]; changed: boolean }> {
  const { registration, scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
  );
  assertScoringWindowOpen(
    await deps.eventRepository.get(registration.eventId),
    new Date(),
  );
  const byId = new Map(scope.juryCriteria.map((c) => [c.id, c]));

  for (const item of payload.items) {
    const criterion = byId.get(item.criterionId);
    if (!criterion) {
      throw new ScoreValidationError(
        `Критерият ${item.criterionId} не се отнася за този участник`,
      );
    }
    if (item.value < 0 || item.value > criterion.maxPoints) {
      throw new ScoreValidationError(
        `Оценката за „${criterion.name}“ трябва да е между 0 и ${criterion.maxPoints}`,
      );
    }
    if (!onGrid(item.value, scope.pointStep)) {
      throw new ScoreValidationError(
        `Оценката за „${criterion.name}“ трябва да е кратна на ${scope.pointStep}`,
      );
    }
  }

  const mine = new Map(
    (await deps.scoreRepository.listByRegistration(registration.id))
      .filter(
        (s) => s.jurySubject === payload.jurySubject && s.source === "jury",
      )
      .map((s) => [s.criterionId, s]),
  );
  if (
    scope.juryCriteria.length > 0 &&
    scope.juryCriteria.every((c) => mine.get(c.id)?.isFinished)
  ) {
    throw new ScoresAlreadyFinishedError();
  }

  const scores: Score[] = [];
  let changed = false;
  for (const item of payload.items) {
    const existing = mine.get(item.criterionId);
    if (existing && existing.value === item.value) {
      scores.push(existing);
      continue;
    }
    changed = true;
    scores.push(
      await deps.scoreRepository.upsertScore({
        registrationId: registration.id,
        criterionId: item.criterionId,
        jurySubject: payload.jurySubject,
        value: item.value,
        isFinished: false,
        source: "jury",
      }),
    );
  }
  return { scores, changed };
}

/**
 * Mark this jury member's scoring of a registration complete. Requires a score
 * for every applicable criterion, and blocks once `maxExaminers` other jury have
 * already finished. Only while the event is running.
 */
export async function finishScoresFn(
  payload: { registrationId: string; jurySubject: string },
  deps: Deps,
): Promise<Score[]> {
  const { registration, scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
  );
  assertScoringWindowOpen(
    await deps.eventRepository.get(registration.eventId),
    new Date(),
  );
  const criterionIds = scope.juryCriteria.map((c) => c.id);
  const all = await deps.scoreRepository.listByRegistration(registration.id);

  // This jury must have a value for every applicable criterion.
  const mine = new Map(
    all
      .filter(
        (s) => s.jurySubject === payload.jurySubject && s.source === "jury",
      )
      .map((s) => [s.criterionId, s]),
  );
  if (!criterionIds.every((id) => mine.has(id))) {
    throw new ScoreNotFinishableError();
  }

  // Enforce the examiner cap (jury who already finished ALL criteria).
  const finishedByJuror = new Map<string, Set<string>>();
  for (const s of all) {
    if (!s.isFinished || s.source !== "jury") continue;
    const done = finishedByJuror.get(s.jurySubject) ?? new Set<string>();
    done.add(s.criterionId);
    finishedByJuror.set(s.jurySubject, done);
  }
  const finishedJurors = [...finishedByJuror.entries()]
    .filter(([, done]) => criterionIds.every((id) => done.has(id)))
    .map(([subject]) => subject);
  const alreadyFinished = finishedJurors.includes(payload.jurySubject);
  if (
    !alreadyFinished &&
    scope.maxExaminers > 0 &&
    finishedJurors.length >= scope.maxExaminers
  ) {
    throw new MaxExaminersReachedError();
  }

  const finished: Score[] = [];
  for (const id of criterionIds) {
    const existing = mine.get(id)!;
    finished.push(
      await deps.scoreRepository.upsertScore({
        registrationId: registration.id,
        criterionId: id,
        jurySubject: payload.jurySubject,
        value: existing.value,
        isFinished: true,
        source: "jury",
      }),
    );
  }
  return finished;
}
