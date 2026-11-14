import {
  DomainError,
  type CategoryRepository,
  type Criterion,
  type CriterionRepository,
  type EventScoringConfigRepository,
  type EventRepository,
  type JuryAssignmentRepository,
  type ParticipantLogisticsRepository,
  type Registration,
  type RegistrationRepository,
  type PhaseRepository,
  type Score,
  type ScoreRepository,
  type ScoreSubmitItem,
  mainParticipation,
  participationIn,
} from "../../core";
import { NOT_COMING_SCORING_MESSAGE } from "../accommodation/logisticsFns";
import { jurorCriteria } from "./phaseLock";
import {
  assertUnitAttendance,
  NotInCategoryError,
  scoringUnitOf,
  type ScoringUnit,
} from "./scoringUnit";
import { assertScoringWindowOpen } from "./scoringWindow";
import { getTopNQualification } from "./topNQualification";
import { hasAtMostOneDecimal, oneDecimalMessage } from "./pointsPrecision";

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

/** Correcting is for finished scores; a draft is edited by scoring it. */
export class ScoresNotFinishedError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Можете да коригирате само приключени оценки") {
    super(message);
  }
}

/** The criterion belongs to a phase other than the current one (see `phaseLock`). */
export class ScoringPhaseLockedError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Критерият не е от текущия етап, затова сега не може да се оценява. Предстоящ етап се отваря, когато стане текущ; оценките от минал етап може да коригира само администратор.",
  ) {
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
  /** „Няма да дойде“ locks a participant's scores (written, not read). */
  participantLogisticsRepository: Pick<
    ParticipantLogisticsRepository,
    "findByRegistration"
  >;
}


interface Scope {
  /** The criteria the jury member may score now. */
  juryCriteria: Criterion[];
  /** Assigned criteria of a phase other than the current one: read-only. */
  lockedCriteria: Criterion[];
  /** Per locked criterion: the phase that keeps it closed, and whether it is still to come. */
  lockedPhases: Map<string, { phaseId: string | null; upcoming: boolean }>;
  pointStep: number;
  maxExaminers: number;
}

/** Value lands on the point-step grid (tolerant of float noise). */
/**
 * Resolves the jury criteria + settings for a category and division. Subcategory
 * criteria take precedence over category criteria; config falls back
 * category-level.
 */
async function resolveScope(
  eventId: string,
  categoryId: string,
  subcategoryId: string | null,
  deps: Deps,
): Promise<Scope> {
  const all = (
    await deps.criterionRepository.listByEventCategory(eventId, categoryId)
  ).filter((c) => !c.isAutomatic);

  let juryCriteria = all.filter((c) => c.subcategoryId === null);
  if (subcategoryId) {
    const sub = all.filter((c) => c.subcategoryId === subcategoryId);
    if (sub.length > 0) juryCriteria = sub;
  }

  const scoped = await deps.eventScoringConfigRepository.findScope(
    eventId,
    categoryId,
    subcategoryId,
  );
  const fallback =
    !scoped && subcategoryId
      ? await deps.eventScoringConfigRepository.findScope(
          eventId,
          categoryId,
          null,
        )
      : null;
  const config = scoped ?? fallback;

  return {
    juryCriteria,
    lockedCriteria: [],
    lockedPhases: new Map(),
    pointStep: config?.pointStep ?? 0.5,
    maxExaminers: config?.maxExaminers ?? 2,
  };
}

/** What names the category a registration is scored in. */
export interface ScoredCategoryAsk {
  /** Asked for outright (the scope of a read, or of a turn-in). */
  categoryId?: string;
  /** The scores written: their criteria all belong to one category. */
  items?: ScoreSubmitItem[];
}

/**
 * The category a registration is scored in: the one asked for, else the one
 * the scored criteria belong to, else the main one. A person takes part in
 * several categories and each criterion belongs to one, so the category is what
 * keeps a person's other participations out of the way.
 */
export async function resolveScoredCategoryId(
  registration: Registration,
  ask: ScoredCategoryAsk,
  deps: { criterionRepository: Pick<CriterionRepository, "listByEventCategory"> },
): Promise<string> {
  if (ask.categoryId) return ask.categoryId;
  const heldCategoryIds = [
    ...new Set(
      registration.participations
        .map((p) => p.categoryId)
        .filter((id): id is string => id !== null),
    ),
  ];
  if (ask.items && ask.items.length > 0 && heldCategoryIds.length > 0) {
    // Which of the person's categories each criterion belongs to; one that
    // belongs to none of them does not apply to this person.
    const owner = new Map<string, string>();
    for (const categoryId of heldCategoryIds) {
      if (ask.items.every((item) => owner.has(item.criterionId))) break;
      for (const criterion of await deps.criterionRepository.listByEventCategory(
        registration.eventId,
        categoryId,
      )) {
        owner.set(criterion.id, categoryId);
      }
    }
    const categoryIds = new Set<string>();
    for (const item of ask.items) {
      const categoryId = owner.get(item.criterionId);
      if (!categoryId) {
        throw new ScoreValidationError(
          `Критерият ${item.criterionId} не се отнася за този участник`,
        );
      }
      categoryIds.add(categoryId);
    }
    if (categoryIds.size > 1) {
      throw new ScoreValidationError(
        "Оценките са за критерии от различни категории. Запишете ги поотделно.",
      );
    }
    return [...categoryIds][0]!;
  }
  const main = mainParticipation(registration).categoryId;
  if (!main) throw new RegistrationNotScorableError();
  return main;
}

async function loadScorable(
  registrationId: string,
  jurySubject: string,
  deps: Deps,
  ask: ScoredCategoryAsk = {},
): Promise<{
  registration: Registration;
  unit: ScoringUnit;
  scope: Scope;
  categoryId: string;
  /** The event's current phase, if one is set. */
  currentPhaseId: string | null;
}> {
  const registration = await deps.registrationRepository.get(registrationId);
  if (!registration) throw new RegistrationNotFoundError();
  const categoryId = await resolveScoredCategoryId(registration, ask, deps);
  // In a group category the group is the unit, and has no subcategory of its own.
  const unit = await scoringUnitOf(registration, categoryId, deps);
  const participation = participationIn(registration, categoryId);
  if (!participation) throw new NotInCategoryError();
  if (participation.turnedInAt === null) throw new WorkNotTurnedInError();
  const subcategoryIds = new Set(
    unit.members.map(
      (member) => participationIn(member, categoryId)?.subcategoryId ?? null,
    ),
  );

  const assignments = await deps.juryAssignmentRepository.listByJury(
    registration.eventId,
    jurySubject,
  );
  // A juror of one subcategory scores the groups with a member in it.
  const matchingAssignments = assignments.filter(
    (a) =>
      a.categoryId === categoryId &&
      (a.subcategoryId === null || subcategoryIds.has(a.subcategoryId)),
  );
  if (matchingAssignments.length === 0) throw new ScoringAccessError();

  // A group has no subcategory of its own: score it against the category's.
  const subcategoryId = unit.isGroup ? null : (participation.subcategoryId ?? null);
  const scope = await resolveScope(
    registration.eventId,
    categoryId,
    subcategoryId,
    deps,
  );
  const qualification = await getTopNQualification(
    { eventId: registration.eventId, categoryId, subcategoryId },
    deps,
  );
  if (
    qualification.restricted &&
    !qualification.registrationIds.has(registration.id)
  ) {
    throw new TopNScoringAccessError();
  }
  const event = await deps.eventRepository.get(registration.eventId);
  const currentPhaseId = event?.currentPhaseId ?? null;
  // Phase order decides what is still to come; only needed with a current phase.
  const phases = currentPhaseId
    ? await deps.phaseRepository.listByEvent(registration.eventId)
    : [];
  const { editable, locked } = jurorCriteria(
    scope.juryCriteria,
    matchingAssignments.map((assignment) => assignment.phaseId ?? null),
    currentPhaseId,
    phases,
  );
  return {
    registration,
    unit,
    categoryId,
    scope: {
      ...scope,
      juryCriteria: editable,
      lockedCriteria: locked.map((entry) => entry.criterion),
      lockedPhases: new Map(
        locked.map((entry) => [
          entry.criterion.id,
          { phaseId: entry.phaseId, upcoming: entry.upcoming },
        ]),
      ),
    },
    currentPhaseId,
  };
}

/**
 * One jury score written for the unit: the participant, or every member of
 * their group alike (ADR 0013). Returns the target registration's row.
 */
async function upsertForUnit(
  unit: ScoringUnit,
  registrationId: string,
  input: Omit<Parameters<ScoreRepository["upsertScore"]>[0], "registrationId">,
  deps: Pick<Deps, "scoreRepository">,
): Promise<Score> {
  let target: Score | null = null;
  for (const member of unit.members) {
    const row = await deps.scoreRepository.upsertScore({
      ...input,
      registrationId: member.id,
    });
    if (member.id === registrationId) target = row;
  }
  return target!;
}

/**
 * Every item targets a criterion the jury member may score now, within its
 * max and on the point-step grid. Throws before anything is written.
 */
function assertItemsValid(items: ScoreSubmitItem[], scope: Scope): void {
  const byId = new Map(scope.juryCriteria.map((c) => [c.id, c]));
  const lockedIds = new Set(scope.lockedCriteria.map((c) => c.id));
  for (const item of items) {
    if (lockedIds.has(item.criterionId)) throw new ScoringPhaseLockedError();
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
    if (!hasAtMostOneDecimal(item.value)) {
      throw new ScoreValidationError(oneDecimalMessage(criterion.name));
    }
  }
}

/** The jury member's own jury scores for a registration, by criterion. */
async function myScoresOf(
  registrationId: string,
  jurySubject: string,
  deps: Deps,
): Promise<Map<string, Score>> {
  return new Map(
    (await deps.scoreRepository.listByRegistration(registrationId))
      .filter((s) => s.jurySubject === jurySubject && s.source === "jury")
      .map((s) => [s.criterionId, s]),
  );
}

const finishedAll = (criteria: Criterion[], mine: Map<string, Score>) =>
  criteria.length > 0 && criteria.every((c) => mine.get(c.id)?.isFinished);

// --- Use cases ---------------------------------------------------------------

export interface ScoringContext {
  criteria: { id: string; name: string; maxPoints: number }[];
  /** Criteria of another phase: shown read-only, with why they are locked. */
  lockedCriteria: {
    id: string;
    name: string;
    maxPoints: number;
    phaseName: string;
    /** Its phase comes after the current one: not open yet, rather than closed. */
    upcoming: boolean;
    value: number | null;
  }[];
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
  payload: { registrationId: string; jurySubject: string; categoryId?: string },
  deps: Deps,
): Promise<ScoringContext> {
  const { registration, scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
    { categoryId: payload.categoryId },
  );
  const mine = await myScoresOf(
    payload.registrationId,
    payload.jurySubject,
    deps,
  );
  const phases =
    scope.lockedCriteria.length > 0
      ? await deps.phaseRepository.listByEvent(registration.eventId)
      : [];
  const phaseNames = new Map(phases.map((p) => [p.id, p.name]));
  return {
    criteria: scope.juryCriteria.map((c) => ({
      id: c.id,
      name: c.name,
      maxPoints: c.maxPoints,
    })),
    lockedCriteria: scope.lockedCriteria.map((c) => ({
      id: c.id,
      name: c.name,
      maxPoints: c.maxPoints,
      phaseName: phaseNames.get(scope.lockedPhases.get(c.id)?.phaseId ?? "") ?? "",
      upcoming: scope.lockedPhases.get(c.id)?.upcoming ?? false,
      value: mine.get(c.id)?.value ?? null,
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
    finishedByMe: finishedAll(scope.juryCriteria, mine),
  };
}

/** Read the current jury member's own scores for a registration (resume). */
export async function getMyScoresFn(
  payload: { registrationId: string; jurySubject: string; categoryId?: string },
  deps: Deps,
): Promise<Score[]> {
  const { scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
    { categoryId: payload.categoryId },
  );
  const criterionIds = new Set(
    [...scope.juryCriteria, ...scope.lockedCriteria].map(
      (criterion) => criterion.id,
    ),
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
  const { registration, unit, scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
    { items: payload.items },
  );
  await assertUnitAttendance(unit, NOT_COMING_SCORING_MESSAGE, deps);
  assertScoringWindowOpen(
    await deps.eventRepository.get(registration.eventId),
    new Date(),
  );
  assertItemsValid(payload.items, scope);

  const mine = await myScoresOf(registration.id, payload.jurySubject, deps);
  if (finishedAll(scope.juryCriteria, mine)) {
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
      await upsertForUnit(
        unit,
        registration.id,
        {
          criterionId: item.criterionId,
          jurySubject: payload.jurySubject,
          value: item.value,
          isFinished: false,
          source: "jury",
        },
        deps,
      ),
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
  payload: { registrationId: string; jurySubject: string; categoryId?: string },
  deps: Deps,
): Promise<Score[]> {
  const { registration, unit, scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
    { categoryId: payload.categoryId },
  );
  await assertUnitAttendance(unit, NOT_COMING_SCORING_MESSAGE, deps);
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
      await upsertForUnit(
        unit,
        registration.id,
        {
          criterionId: id,
          jurySubject: payload.jurySubject,
          value: existing.value,
          isFinished: true,
          source: "jury",
        },
        deps,
      ),
    );
  }
  return finished;
}

/**
 * A jury member corrects their own finished scores for a registration, like an
 * organizer's correction: only values they already entered, each validated as
 * when scoring, and the scores stay finished. Only while the event runs and
 * only in the current phase (see `phaseLock`).
 */
export async function correctMyScoresFn(
  payload: {
    registrationId: string;
    jurySubject: string;
    items: ScoreSubmitItem[];
  },
  deps: Deps,
): Promise<{ scores: Score[]; changed: boolean }> {
  const { registration, unit, scope } = await loadScorable(
    payload.registrationId,
    payload.jurySubject,
    deps,
    { items: payload.items },
  );
  await assertUnitAttendance(unit, NOT_COMING_SCORING_MESSAGE, deps);
  assertScoringWindowOpen(
    await deps.eventRepository.get(registration.eventId),
    new Date(),
  );
  assertItemsValid(payload.items, scope);

  const mine = await myScoresOf(registration.id, payload.jurySubject, deps);
  if (!finishedAll(scope.juryCriteria, mine)) {
    throw new ScoresNotFinishedError();
  }

  const scores: Score[] = [];
  let changed = false;
  for (const item of payload.items) {
    const existing = mine.get(item.criterionId)!;
    if (existing.value === item.value) {
      scores.push(existing);
      continue;
    }
    changed = true;
    scores.push(
      await upsertForUnit(
        unit,
        registration.id,
        {
          criterionId: item.criterionId,
          jurySubject: payload.jurySubject,
          value: item.value,
          isFinished: true,
          source: "jury",
        },
        deps,
      ),
    );
  }
  return { scores, changed };
}
