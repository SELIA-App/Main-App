import type {
  CategoryLabelRepository,
  CategoryRepository,
  Criterion,
  CriterionRepository,
  EventRepository,
  EventScoringConfigRepository,
  JuryAssignment,
  JuryAssignmentRepository,
  ParticipantDirectory,
  ParticipantGroupRepository,
  ParticipantLogisticsRepository,
  ParticipationRepository,
  PhaseRepository,
  Registration,
  RegistrationRepository,
  Score,
  ScoreRepository,
  ScoreSubmitItem,
  ScoringActivityLog,
  ScoringChangeKind,
  SubcategoryRepository,
} from "../../core";
import {
  abbreviatedFullName,
  labelNameOf,
  mainParticipation,
  participationIn,
  type Participation,
} from "../../core";
import { OVERLAP_MS } from "../shared/liveChangesFns";
import { mapConcurrent } from "../shared/mapConcurrent";
import { computeCategoryResults } from "./computeCategoryResults";
import { CancelledRegistrationImmutableError } from "../registration/updateRegistrationFn";
import { NOT_COMING_SCORING_MESSAGE } from "../accommodation/logisticsFns";
import {
  assertUnitAttendance,
  scoringUnitOf,
  unitParticipations,
} from "./scoringUnit";
import {
  RegistrationNotFoundError,
  RegistrationNotScorableError,
  resolveScoredCategoryId,
  ScoreValidationError,
  ScoringAccessError,
} from "./juryScoringFns";
import {
  assertScoringWindowOpen,
  scoringWindowState,
  type ScoringWindowState,
} from "./scoringWindow";
import { splitByPhaseLock } from "./phaseLock";
import { hasAtMostOneDecimal, oneDecimalMessage } from "./pointsPrecision";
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
  participantLogisticsRepository: ParticipantLogisticsRepository;
  participantGroupRepository: Pick<ParticipantGroupRepository, "listByEventCategory">;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
}

/** Where a juror stands on a participant: nothing, a draft, or finished. */
export type ScoringState = "todo" | "draft" | "finished";

/** Who is looking: a jury member (by subject) and/or an organizer. */
export interface ScoringViewer {
  subject: string;
  /** `scoring:admin` — may correct scores. */
  isAdmin: boolean;
  /**
   * `scoring:admin` or `scoring:coordinator` — sees every category and every
   * juror's scores, at any time. Defaults to `isAdmin`.
   */
  seesAll?: boolean;
  /**
   * Holds the juror's permission (`scoring:jury`). Without it a jury
   * assignment does not count: the scoring endpoints would refuse them.
   * Defaults to true.
   */
  isJuror?: boolean;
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
  /** Where "now" falls in the event's run; jurors score only while `active`. */
  window: ScoringWindowState;
  event: ScoringEventSummary;
  isAdmin: boolean;
  /** The tabs: the viewer's assignments, or every scored category for an admin or coordinator. */
  scopes: ScoringBoardScope[];
}

const seesAll = (viewer: ScoringViewer) => viewer.seesAll ?? viewer.isAdmin;

/**
 * What the scoring module shows for the selected event. A juror may open any
 * event they are assigned to, at any time; an admin or coordinator any event.
 */
export async function getScoringOverviewFn(
  payload: { eventId: string },
  viewer: ScoringViewer,
  deps: Deps,
): Promise<ScoringOverview> {
  const event = await deps.eventRepository.get(payload.eventId);
  if (!event) throw new ScoringAccessError();
  const assignments = (
    await deps.juryAssignmentRepository.listBySubject(viewer.subject)
  ).filter((a) => a.eventId === event.id);
  if (!seesAll(viewer) && assignments.length === 0) {
    throw new ScoringAccessError();
  }
  const window = scoringWindowState(event, viewer.now);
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
  if (seesAll(viewer)) {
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
  } else {
    const seen = new Set<string>();
    for (const a of assignments) {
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
  /** The juror's display name from Logto; null when the lookup fails. */
  name: string | null;
  state: ScoringState;
  /** criterionId -> value (drafts included). */
  scores: Record<string, number>;
  total: number | null;
}

export interface ScoringBoardParticipant {
  registrationId: string;
  code: string;
  name: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  /**
   * The participation's label („Етикет“) in this category, to help the jury
   * form groups; null when it has none (and for a group row, whose members
   * carry theirs).
   */
  categoryLabelName: string | null;
  turnedIn: boolean;
  turnedInAt: Date | null;
  /** The Registry recorded the arrival; turned in without it needs a look. */
  attended: boolean;
  /** False: marked „Няма да дойде“, so nothing can be turned in or scored. */
  willAttend: boolean;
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
  /**
   * A group category: the row is the Participant group (its first member by
   * code stands for it), scored once for every member. Null otherwise.
   */
  group: ScoringBoardGroup | null;
  /**
   * Why this row cannot be turned in or scored in a group category: no group
   * yet, or a member marked „Няма да дойде“. Null when nothing blocks it.
   */
  scoringBlocked: "no_group" | "member_not_coming" | null;
}

export interface ScoringBoardGroupMember {
  registrationId: string;
  code: string;
  name: string | null;
  subcategoryName: string | null;
  categoryLabelName: string | null;
  attended: boolean;
  willAttend: boolean;
}

export interface ScoringBoardGroup {
  id: string;
  name: string;
  members: ScoringBoardGroupMember[];
}

export interface ScoringBoard {
  scope: ScoringBoardScope & { eventId: string };
  /** The category is scored by Participant group: one row per group. */
  isGroup: boolean;
  /** `scoring:admin`: may correct jurors' scores. */
  isAdmin: boolean;
  /** Admin or coordinator: every juror's scores are included (read-only unless admin). */
  seesAll: boolean;
  /** Where "now" falls in the event's run. */
  window: ScoringWindowState;
  /** The viewer has an assignment here and the event runs, so may score (and mark work turned in). */
  canScore: boolean;
  /**
   * The viewer is assigned here and the event runs, but lacks the juror's
   * permission (`scoring:jury`), so the board shows scoring as unavailable.
   */
  jurorRoleMissing: boolean;
  /** Column order: every jury criterion any listed participant uses. */
  criteria: ScoringBoardCriterion[];
  hasAutomatic: boolean;
  /** The current phase is Top-N-only: only the qualifiers are listed. */
  topNRestricted: boolean;
  /** The event's current phase, if one is set. */
  currentPhaseName: string | null;
  /**
   * Criteria the viewer, as a juror, may no longer score or correct: they
   * belong to a phase other than the current one (see `phaseLock`).
   */
  lockedCriterionIds: string[];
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
 * scores, the jury averages and totals. Jurors
 * open only a scope they are assigned to, at any time, but score only while
 * the event runs; admins and coordinators see everything, always, with
 * per-criterion averages and every juror's scores.
 */
export async function getScoringBoardFn(
  payload: BoardPayload,
  viewer: ScoringViewer,
  deps: Deps,
): Promise<ScoringBoard> {
  return (await buildScoringBoard(payload, viewer, deps)).board;
}

interface BoardPayload {
  eventId: string;
  categoryId: string;
  subcategoryId: string | null;
}

/**
 * The board, plus when each registration of the scope last changed (its own
 * row, its participations, its arrival, any of its scores) and every registration of the scope,
 * listed or not, for {@link getScoringBoardChangesFn}.
 */
async function buildScoringBoard(
  payload: BoardPayload,
  viewer: ScoringViewer,
  deps: Deps,
): Promise<{
  board: ScoringBoard;
  changedAt: Map<string, number>;
  inScope: Registration[];
}> {
  const { eventId, categoryId, subcategoryId } = payload;
  const event = await deps.eventRepository.get(eventId);
  if (!event) throw new ScoringAccessError();

  const assignedHere = (
    await deps.juryAssignmentRepository.listByJury(eventId, viewer.subject)
  ).filter((a) => a.categoryId === categoryId);
  const coversScope = assignedHere.some(
    (a) => a.subcategoryId === null || a.subcategoryId === subcategoryId,
  );
  // Without the juror's permission an assignment does not count.
  const myAssignments = viewer.isJuror === false ? [] : assignedHere;
  const assigned = coversScope && viewer.isJuror !== false;
  if (!seesAll(viewer) && !assigned) throw new ScoringAccessError();
  const window = scoringWindowState(event, viewer.now);
  const currentPhase = event.currentPhaseId
    ? await deps.phaseRepository.get(event.currentPhaseId)
    : null;
  // A juror may open the board any time but scores only while the event runs.
  const canScore = assigned && window === "active";
  const jurorRoleMissing =
    coversScope && viewer.isJuror === false && window === "active";

  const category = await deps.categoryRepository.get(categoryId);
  const subcategory = subcategoryId
    ? await deps.subcategoryRepository.get(subcategoryId)
    : null;
  const allCriteria = await deps.criterionRepository.listByEventCategory(
    eventId,
    categoryId,
  );
  const eventAssignments = seesAll(viewer)
    ? await deps.juryAssignmentRepository.listByEvent(eventId)
    : [];

  // A group category is scored by Participant group, as one (ADR 0013).
  const isGroup = category?.isGroup === true;
  // Everyone taking part in the category, main or additional, is looked at
  // through that one participation.
  const part = (r: Registration): Participation =>
    participationIn(r, categoryId)!;
  const inCategory = (
    await deps.registrationRepository.listByEvent(eventId)
  ).filter((r) => participationIn(r, categoryId) !== undefined);
  const activeMembers = new Map<string, Registration[]>();
  if (isGroup) {
    for (const r of inCategory) {
      const groupId = part(r).participantGroupId;
      if (!groupId) continue;
      if (r.status !== "confirmed" && r.status !== "waitlisted") continue;
      activeMembers.set(groupId, [...(activeMembers.get(groupId) ?? []), r]);
    }
  }
  /** Whose subcategories count for a registration: its group's, in a group category. */
  const unitOf = (r: Registration): Registration[] => {
    const groupId = part(r).participantGroupId;
    return (isGroup && groupId ? activeMembers.get(groupId) : undefined) ?? [r];
  };
  const coversUnit = (a: JuryAssignment, r: Registration) =>
    unitOf(r).some((m) => covers(a, categoryId, part(m).subcategoryId ?? null));

  // The scope's registrations, cancelled ones included. A group is in a
  // subcategory's scope when any member is.
  const inScope = inCategory.filter(
    (r) =>
      (subcategoryId === null ||
        unitOf(r).some((m) => part(m).subcategoryId === subcategoryId)) &&
      // A juror assigned to one subcategory sees only that subcategory.
      (seesAll(viewer) || myAssignments.some((a) => coversUnit(a, r))),
  );
  const registrations = inScope.filter(
    (r) => r.status === "confirmed" || r.status === "waitlisted",
  );

  // Each subcategory is scored (criteria, config, Top-N) on its own; a
  // group category only as a whole.
  const groups = new Map<string | null, Registration[]>();
  for (const r of registrations) {
    const key = isGroup ? null : (part(r).subcategoryId ?? null);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  // Only this category's scores: a person's other categories do not count here.
  const categoryCriterionIds = new Set(allCriteria.map((c) => c.id));
  const scores = (
    await deps.scoreRepository.listByRegistrationIds(
      registrations.map((r) => r.id),
    )
  ).filter((s) => categoryCriterionIds.has(s.criterionId));
  const logistics =
    await deps.participantLogisticsRepository.listByEvent(eventId);
  const arrived = new Set(
    logistics
      .filter((l) => l.arrivedAt !== null)
      .map((l) => l.registrationId),
  );
  const notComing = new Set(
    logistics.filter((l) => !l.willAttend).map((l) => l.registrationId),
  );
  const changedAt = new Map<string, number>();
  const stamp = (registrationId: string, at: Date | undefined) => {
    if (!at) return;
    const ms = at.getTime();
    if (ms > (changedAt.get(registrationId) ?? -Infinity)) {
      changedAt.set(registrationId, ms);
    }
  };
  for (const r of inScope) {
    stamp(r.id, r.updatedAt);
    // Turn-in and group are stamped on the participation in this category.
    stamp(r.id, part(r).updatedAt);
  }
  for (const l of logistics) stamp(l.registrationId, l.updatedAt);
  for (const s of scores) stamp(s.registrationId, s.updatedAt);
  const scoresByReg = new Map<string, Score[]>();
  for (const s of scores) {
    scoresByReg.set(s.registrationId, [
      ...(scoresByReg.get(s.registrationId) ?? []),
      s,
    ]);
  }

  const shown: { registration: Registration; row: Omit<ScoringBoardParticipant, "code" | "name" | "subcategoryName" | "categoryLabelName" | "registrationId"> }[] = [];
  const usedCriterionIds = new Set<string>();
  let hasAutomatic = false;
  let topNRestricted = false;
  const lockedCriterionIds = new Set<string>();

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

    const myCriteria = assigned
      ? forAssignmentPhases(
          juryCriteria,
          isGroup
            ? myAssignments
            : myAssignments.filter((a) =>
                covers(a, categoryId, groupSubcategoryId),
              ),
        )
      : [];
    const { editable: myEditable, locked: myLocked } = splitByPhaseLock(
      myCriteria,
      event.currentPhaseId,
    );
    for (const c of myLocked) lockedCriterionIds.add(c.id);
    // A juror's state and the examiner cap count only what they score now.
    const myCriterionIds = myEditable.map((c) => c.id);
    const myShownIds = myCriteria.map((c) => c.id);
    const shownCriteria = seesAll(viewer) ? juryCriteria : myCriteria;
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
      if (assigned) {
        const mine = regScores.filter(
          (s) =>
            s.jurySubject === viewer.subject &&
            myShownIds.includes(s.criterionId),
        );
        myScores = Object.fromEntries(mine.map((s) => [s.criterionId, s.value]));
        myState = stateOf(
          mine.filter((s) => myCriterionIds.includes(s.criterionId)),
          myCriterionIds,
        );
        myTotal = mine.length > 0 ? sum(mine.map((s) => s.value)) : null;
      }

      let jurors: ScoringBoardJuror[] | null = null;
      if (seesAll(viewer)) {
        const subjects = new Set<string>([
          ...eventAssignments
            .filter((a) => coversUnit(a, registration))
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
            name: null, // filled in below, one lookup per juror for the whole board
            state: stateOf(rows, allJuryIds),
            scores: Object.fromEntries(rows.map((s) => [s.criterionId, s.value])),
            total: rows.length > 0 ? sum(rows.map((s) => s.value)) : null,
          };
        });
      }

      const capacityIds = assigned && !seesAll(viewer) ? myCriterionIds : allJuryIds;
      const finishedJurors = finishedJurorCount(regScores, capacityIds);
      shown.push({
        registration,
        row: {
          subcategoryId: part(registration).subcategoryId ?? null,
          turnedIn: part(registration).turnedInAt !== null,
          turnedInAt: part(registration).turnedInAt,
          attended: arrived.has(registration.id),
          willAttend: !notComing.has(registration.id),
          pointStep,
          criterionIds: shownCriteria.map((c) => c.id),
          myScores,
          myTotal,
          myState,
          criteriaAverages: seesAll(viewer) ? result.criteriaAverages : null,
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
          group: null,
          scoringBlocked:
            isGroup && !part(registration).participantGroupId ? "no_group" : null,
        },
      });
    }
  }

  // Names come from the identity provider (Logto).
  const subjects = [...new Set(shown.map((s) => s.registration.logtoSubject))];
  const jurorSubjects = shown.flatMap(
    (s) => s.row.jurors?.map((j) => j.subject) ?? [],
  );
  await deps.participantDirectory.ensureAllIds([
    ...new Set([...subjects, ...jurorSubjects]),
  ]);
  // Any assigned or scoring juror, whether or not they still hold the jury role.
  const jurorNames = await displayNames(deps.participantDirectory, jurorSubjects);
  for (const { row } of shown) {
    for (const juror of row.jurors ?? []) {
      juror.name = jurorNames.get(juror.subject) ?? null;
    }
  }
  const personNames = new Map(
    await mapConcurrent(subjects, 10, async (subject) => {
      const profile = await deps.participantDirectory
        .findById(subject)
        .catch(() => null);
      return [subject, profile ? abbreviatedFullName(profile) : null] as const;
    }),
  );
  const subcategoryNames = new Map<string, string | null>();
  for (const id of new Set(
    shown.map((s) => part(s.registration).subcategoryId).filter(Boolean),
  )) {
    subcategoryNames.set(
      id!,
      (await deps.subcategoryRepository.get(id!))?.name ?? null,
    );
  }

  const labels = new Map(
    (await deps.categoryLabelRepository.listByCategory(categoryId)).map(
      (label) => [label.id, { categoryId: label.categoryId, name: label.name }] as const,
    ),
  );
  const rows: ScoringBoardParticipant[] = shown.map(({ registration, row }) => {
    const { subcategoryId } = part(registration);
    return {
      registrationId: registration.id,
      code: registration.code,
      name: personNames.get(registration.logtoSubject) ?? null,
      subcategoryName: subcategoryId
        ? (subcategoryNames.get(subcategoryId) ?? null)
        : null,
      categoryLabelName: labelNameOf(part(registration), labels),
      ...row,
    };
  });
  const participants = isGroup
    ? await collapseIntoGroups(rows, shown, changedAt, eventId, categoryId, deps)
    : rows;

  const board: ScoringBoard = {
    isGroup,
    scope: {
      eventId,
      categoryId,
      categoryName: category?.name ?? "",
      subcategoryId,
      subcategoryName: subcategory?.name ?? null,
    },
    isAdmin: viewer.isAdmin,
    seesAll: seesAll(viewer),
    window,
    canScore,
    jurorRoleMissing,
    criteria: allCriteria
      .filter((c) => usedCriterionIds.has(c.id))
      .sort((a, b) => a.position - b.position)
      .map((c) => ({ id: c.id, name: c.name, maxPoints: c.maxPoints })),
    hasAutomatic,
    topNRestricted,
    currentPhaseName: currentPhase?.name ?? null,
    lockedCriterionIds: [...lockedCriterionIds],
    participants: participants.sort((a, b) =>
      a.code.localeCompare(b.code, "bg", { numeric: true }),
    ),
  };
  return { board, changedAt, inScope };
}

/**
 * A group category's rows: one per Participant group, its first member by
 * code standing for it (every member has the same scores), with the members
 * listed and the latest change of any member; who has no group stays a row of
 * their own, blocked. A member marked „Няма да дойде“ blocks the group.
 */
async function collapseIntoGroups(
  rows: ScoringBoardParticipant[],
  shown: { registration: Registration }[],
  changedAt: Map<string, number>,
  eventId: string,
  categoryId: string,
  deps: Pick<Deps, "participantGroupRepository">,
): Promise<ScoringBoardParticipant[]> {
  const groupOf = new Map(
    shown.map(({ registration }) => [
      registration.id,
      participationIn(registration, categoryId)?.participantGroupId ?? null,
    ]),
  );
  const names = new Map(
    (
      await deps.participantGroupRepository.listByEventCategory(eventId, categoryId)
    ).map((group) => [group.id, group.name]),
  );
  const byGroup = new Map<string, ScoringBoardParticipant[]>();
  const result: ScoringBoardParticipant[] = [];
  for (const row of rows) {
    const groupId = groupOf.get(row.registrationId);
    if (!groupId) {
      result.push(row);
      continue;
    }
    byGroup.set(groupId, [...(byGroup.get(groupId) ?? []), row]);
  }
  for (const [groupId, members] of byGroup) {
    members.sort((a, b) => a.code.localeCompare(b.code, "bg", { numeric: true }));
    const lead = members[0]!;
    const latest = Math.max(
      ...members.map((m) => changedAt.get(m.registrationId) ?? -Infinity),
    );
    if (latest > -Infinity) changedAt.set(lead.registrationId, latest);
    result.push({
      ...lead,
      categoryLabelName: null,
      attended: members.every((m) => m.attended),
      willAttend: true,
      group: {
        id: groupId,
        name: names.get(groupId) ?? "",
        members: members.map((m) => ({
          registrationId: m.registrationId,
          code: m.code,
          name: m.name,
          subcategoryName: m.subcategoryName,
          categoryLabelName: m.categoryLabelName,
          attended: m.attended,
          willAttend: m.willAttend,
        })),
      },
      scoringBlocked: members.some((m) => !m.willAttend)
        ? "member_not_coming"
        : null,
    });
  }
  return result;
}

// --- Board changes: what the board polls for ---------------------------------

/** One change on the organizers' „Активност на живо“ feed. */
export interface ScoringActivityItem {
  /** Grows with every change; the same change polled twice has the same id. */
  id: number;
  registrationId: string;
  code: string;
  kind: ScoringChangeKind;
  actorSubject: string;
  actorName: string | null;
  jurySubject: string | null;
  juryName: string | null;
  at: Date;
}

export interface ScoringBoardChanges {
  /** The next poll's `since`. */
  cursor: Date;
  /** The listed participants changed since `since` (every one without it), as the board lists them. */
  changes: ScoringBoardParticipant[];
  /** Registrations of the scope changed since `since` that the board no longer lists (cancelled, moved, not qualified). */
  removed: string[];
  /** Organizers only (empty for jurors and on the first poll): the changes since `since`. */
  activity: ScoringActivityItem[];
}

/**
 * What the scoring board polls instead of reloading: the rows of the scope
 * that changed since `since` (their registration, arrival or any score),
 * computed exactly as the board computes them, so the client replaces them
 * as they are. Rows from `OVERLAP_MS` before `since` come again; the client
 * applies them idempotently. Organizers also get the activity feed, limited
 * to the participants the board lists.
 */
export async function getScoringBoardChangesFn(
  payload: BoardPayload & { since?: Date },
  viewer: ScoringViewer,
  deps: Deps & { scoringActivityLog: Pick<ScoringActivityLog, "since"> },
): Promise<ScoringBoardChanges> {
  const cursor = viewer.now;
  const { board, changedAt, inScope } = await buildScoringBoard(
    payload,
    viewer,
    deps,
  );
  const from = payload.since
    ? payload.since.getTime() - OVERLAP_MS
    : -Infinity;
  const changed = (registrationId: string) =>
    (changedAt.get(registrationId) ?? -Infinity) > from;

  const listed = new Map(
    board.participants.map((p) => [p.registrationId, p]),
  );
  const changes = board.participants.filter((p) => changed(p.registrationId));
  // A group's other members are listed through it.
  const throughGroup = new Set(
    board.participants.flatMap(
      (p) => p.group?.members.map((m) => m.registrationId) ?? [],
    ),
  );
  const removed = inScope
    .filter(
      (r) => !listed.has(r.id) && !throughGroup.has(r.id) && changed(r.id),
    )
    .map((r) => r.id);

  const entries =
    seesAll(viewer) && payload.since
      ? deps.scoringActivityLog
          .since(new Date(from))
          .filter((entry) => listed.has(entry.registrationId))
      : [];
  const names = await displayNames(
    deps.participantDirectory,
    entries.flatMap((e) => [e.actorSubject, e.jurySubject ?? null]),
  );
  const activity = entries.map((entry) => ({
    id: entry.id,
    registrationId: entry.registrationId,
    code: listed.get(entry.registrationId)!.code,
    kind: entry.kind,
    actorSubject: entry.actorSubject,
    actorName: names.get(entry.actorSubject) ?? null,
    jurySubject: entry.jurySubject ?? null,
    juryName: entry.jurySubject ? (names.get(entry.jurySubject) ?? null) : null,
    at: entry.at,
  }));

  return { cursor, changes, removed, activity };
}

/** The display name of each person, as the directory has it; none when unknown. */
async function displayNames(
  participantDirectory: Pick<ParticipantDirectory, "findById">,
  subjects: (string | null)[],
): Promise<Map<string, string | null>> {
  const unique = [...new Set(subjects.filter((s): s is string => Boolean(s)))];
  return new Map(
    await mapConcurrent(unique, 10, async (subject) => {
      const profile = await participantDirectory
        .findById(subject)
        .catch(() => null);
      const fullName = [profile?.givenName, profile?.familyName]
        .filter(Boolean)
        .join(" ");
      return [
        subject,
        profile?.name ||
          fullName ||
          profile?.username ||
          profile?.email ||
          null,
      ] as const;
    }),
  );
}

// --- Board actions --------------------------------------------------------------

/**
 * A juror marks a participant's work as turned in from the scoring table, so
 * they can score someone the submission desk missed. Only forward (clearing
 * stays with `scoring:turn-in`), only within the juror's assignment, and only
 * while the event runs. `changed` is false when it was already turned in. In a
 * group category it marks the whole group (run it in a unit of work).
 */
export async function markTurnedInByJuryFn(
  /** `categoryId`: the participation to turn in; absent, the main one. */
  payload: { registrationId: string; categoryId?: string },
  viewer: ScoringViewer,
  deps: Pick<
    Deps,
    | "registrationRepository"
    | "juryAssignmentRepository"
    | "eventRepository"
    | "participantLogisticsRepository"
    | "categoryRepository"
  > & { participationRepository: Pick<ParticipationRepository, "update"> },
): Promise<{ registration: Registration; changed: boolean; memberIds: string[] }> {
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
  const categoryId =
    payload.categoryId ?? mainParticipation(registration).categoryId;
  if (!categoryId) throw new RegistrationNotScorableError();
  const unit = await scoringUnitOf(registration, categoryId, deps);
  const own = participationIn(registration, categoryId)!;
  await assertUnitAttendance(unit, NOT_COMING_SCORING_MESSAGE, deps);
  const assignments = await deps.juryAssignmentRepository.listByJury(
    registration.eventId,
    viewer.subject,
  );
  if (
    !assignments.some((a) =>
      unit.members.some((member) =>
        covers(a, categoryId, participationIn(member, categoryId)?.subcategoryId ?? null),
      ),
    )
  ) {
    throw new ScoringAccessError();
  }
  assertScoringWindowOpen(
    await deps.eventRepository.get(registration.eventId),
    viewer.now,
  );
  const memberIds = unit.members.map((member) => member.id);
  if (own.turnedInAt !== null) {
    return { registration, changed: false, memberIds };
  }
  // The juror's own subject is recorded as who turned the work in.
  for (const participation of unitParticipations(unit)) {
    await deps.participationRepository.update(participation.id, {
      turnedInAt: viewer.now,
      turnedInBySubject: viewer.subject,
    });
  }
  return {
    registration:
      (await deps.registrationRepository.get(registration.id)) ?? registration,
    changed: true,
    memberIds,
  };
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
    | "participantLogisticsRepository"
    | "categoryRepository"
  >,
): Promise<{ scores: Score[]; changed: boolean }> {
  const registration = await deps.registrationRepository.get(
    payload.registrationId,
  );
  if (!registration) throw new RegistrationNotFoundError();
  // The category is the one the corrected criteria belong to.
  const categoryId = await resolveScoredCategoryId(
    registration,
    { items: payload.items },
    deps,
  );
  // A group's scores are corrected for every member alike (ADR 0013).
  const unit = await scoringUnitOf(registration, categoryId, deps);
  await assertUnitAttendance(unit, NOT_COMING_SCORING_MESSAGE, deps);
  const subcategoryId = unit.isGroup
    ? null
    : (participationIn(registration, categoryId)?.subcategoryId ?? null);

  const criteria = juryCriteriaFor(
    await deps.criterionRepository.listByEventCategory(
      registration.eventId,
      categoryId,
    ),
    subcategoryId,
  );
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
    if (!hasAtMostOneDecimal(item.value)) {
      throw new ScoreValidationError(oneDecimalMessage(criterion.name));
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
    let target: Score | null = null;
    for (const member of unit.members) {
      const row = await deps.scoreRepository.upsertScore({
        registrationId: member.id,
        criterionId: item.criterionId,
        jurySubject: payload.jurySubject,
        value: item.value,
        isFinished: current.isFinished,
        source: "jury",
      });
      if (member.id === registration.id) target = row;
    }
    scores.push(target!);
  }
  return { scores, changed };
}
