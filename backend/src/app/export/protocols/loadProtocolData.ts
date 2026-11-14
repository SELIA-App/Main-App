import {
  DomainError,
  participationIn,
  type ParticipantDirectory,
  type ParticipantProfile,
  type JuryAssignment,
  type JuryAssignmentRepository,
  type Registration,
  type SchoolRepository,
} from "../../../core";
import {
  getCategoryResultsFn,
  getSubcategoryResultsFn,
} from "../../scoring/getCategoryResultsFn";
import { abbreviatedFullName } from "../../../core/entities/person-name";
import { isActive } from "../../scoring/scoringUnit";
import { mapConcurrent } from "../../shared/mapConcurrent";
import {
  buildScopeProtocolData,
  type ParticipantInfo,
  type ProtocolScopeInfo,
  type ProtocolScopeRef,
  type ScopeProtocolData,
} from "./protocolData";

type ResultsDeps = Parameters<typeof getCategoryResultsFn>[1];

export type ProtocolDataDependencies = ResultsDeps & {
  schoolRepository: Pick<SchoolRepository, "get">;
  juryAssignmentRepository: Pick<JuryAssignmentRepository, "listByEvent">;
  participantDirectory: Pick<ParticipantDirectory, "ensureAllIds" | "findById">;
};

/** The category or age group of a selection is not one of the event's. */
export class ProtocolScopeNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor(message = "Категорията или възрастовата група не е от това състезание.") {
    super(message);
  }
}

const joinNames = (...parts: (string | null | undefined)[]) =>
  parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");

/** A profile's name for staff: the display name, else the parts joined. */
function fullNameOf(profile: ParticipantProfile | null): string {
  if (!profile) return "";
  return (
    joinNames(profile.givenName, profile.middleName, profile.familyName) ||
    profile.name?.trim() ||
    ""
  );
}

/**
 * Reads what the Protocols of one event need, scope by scope, and builds each
 * scope's data. Registrations, profiles, schools and phases are read once and
 * shared by every scope asked for.
 */
export function createProtocolDataSource(
  eventId: string,
  deps: ProtocolDataDependencies,
) {
  let registrations: Promise<Registration[]> | undefined;
  let notComing: Promise<Set<string>> | undefined;
  let assignments: Promise<JuryAssignment[]> | undefined;
  let phases: ReturnType<typeof deps.phaseRepository.listByEvent> | undefined;
  let event: ReturnType<typeof deps.eventRepository.get> | undefined;
  const profiles = new Map<string, Promise<ParticipantProfile | null>>();
  const schools = new Map<string, ReturnType<typeof deps.schoolRepository.get>>();

  const loadRegistrations = () =>
    (registrations ??= deps.registrationRepository.listByEvent(eventId));
  const loadNotComing = () =>
    (notComing ??= deps.participantLogisticsRepository
      .listByEvent(eventId)
      .then(
        (rows) => new Set(rows.filter((r) => !r.willAttend).map((r) => r.registrationId)),
      ));
  const loadAssignments = () =>
    (assignments ??= deps.juryAssignmentRepository.listByEvent(eventId));
  const loadPhases = () => (phases ??= deps.phaseRepository.listByEvent(eventId));
  const loadEvent = () => (event ??= deps.eventRepository.get(eventId));
  const loadProfile = (subject: string) => {
    let profile = profiles.get(subject);
    if (!profile) {
      profile = deps.participantDirectory.findById(subject).catch(() => null);
      profiles.set(subject, profile);
    }
    return profile;
  };
  const loadSchool = (id: string) => {
    let school = schools.get(id);
    if (!school) {
      school = deps.schoolRepository.get(id);
      schools.set(id, school);
    }
    return school;
  };

  async function participantInfo(
    registration: Registration,
    groupName: string,
  ): Promise<ParticipantInfo> {
    const profile = await loadProfile(registration.logtoSubject);
    const school = registration.schoolId ? await loadSchool(registration.schoolId) : null;
    const fullName = fullNameOf(profile);
    return {
      registrationId: registration.id,
      code: registration.code,
      fullName,
      abbreviatedName: abbreviatedFullName(profile ?? {}) ?? fullName,
      schoolFullName: school?.fullName ?? "",
      schoolShortName: school?.shortName?.trim() || school?.fullName || "",
      schoolSettlement: school?.settlement ?? "",
      participantSettlement: registration.settlement ?? "",
      grade: registration.grade,
      groupName,
    };
  }

  async function load(ref: ProtocolScopeRef): Promise<ScopeProtocolData> {
    const category = await deps.categoryRepository.get(ref.categoryId);
    if (!category || category.eventId !== eventId) {
      throw new ProtocolScopeNotFoundError();
    }
    let subcategoryName: string | null = null;
    if (ref.subcategoryId) {
      const subcategory = await deps.subcategoryRepository.get(ref.subcategoryId);
      if (!subcategory || subcategory.categoryId !== ref.categoryId) {
        throw new ProtocolScopeNotFoundError();
      }
      subcategoryName = subcategory.name;
    }
    const scope: ProtocolScopeInfo = {
      ...ref,
      categoryName: category.name,
      subcategoryName,
      isGroup: category.isGroup === true,
    };

    const scopeResults = ref.subcategoryId
      ? await getSubcategoryResultsFn({ eventId, subcategoryId: ref.subcategoryId }, deps)
      : await getCategoryResultsFn({ eventId, categoryId: ref.categoryId }, deps);

    const inScope = (await loadRegistrations()).filter((r) => {
      if (!isActive(r)) return false;
      const participation = participationIn(r, ref.categoryId);
      return (
        participation !== undefined &&
        (ref.subcategoryId === null || participation.subcategoryId === ref.subcategoryId)
      );
    });
    const notComingIds = await loadNotComing();

    const groupNames = new Map<string, string>();
    if (scope.isGroup) {
      for (const group of await deps.participantGroupRepository.listByEventCategory(
        eventId,
        ref.categoryId,
      )) {
        groupNames.set(group.id, group.name);
      }
    }
    const groupIdOf = (r: Registration) =>
      participationIn(r, ref.categoryId)?.participantGroupId ?? null;

    await deps.participantDirectory.ensureAllIds([
      ...new Set(inScope.map((r) => r.logtoSubject)),
    ]);
    const participants = new Map<string, ParticipantInfo>();
    await mapConcurrent(inScope, 10, async (r) => {
      const groupId = scope.isGroup ? groupIdOf(r) : null;
      participants.set(
        r.id,
        await participantInfo(r, groupId ? (groupNames.get(groupId) ?? "") : ""),
      );
    });

    const groupOf: Record<string, string> = {};
    for (const r of inScope) {
      const groupId = scope.isGroup ? groupIdOf(r) : null;
      if (groupId) groupOf[r.id] = groupId;
    }

    const resultIds = scopeResults.results.participants.map((p) => p.registrationId);
    const scores = resultIds.length
      ? await deps.scoreRepository.listByRegistrationIds(resultIds)
      : [];
    // A participant may also be in other categories: only this scope's criteria count here,
    // else a juror who scored them elsewhere would show up in this scope's protocols.
    const scopeCriterionIds = new Set(scopeResults.criteria.map((c) => c.id));
    const juryScores = scores.filter(
      (s) => s.source === "jury" && scopeCriterionIds.has(s.criterionId),
    );

    // Every juror assigned to the category (and this age group, if narrowed to one), any phase,
    // plus anyone who scored here without an assignment. Named from their profile (else username),
    // also when they no longer hold the role.
    const assigned = (await loadAssignments())
      .filter(
        (a) =>
          a.categoryId === ref.categoryId &&
          (a.subcategoryId === null || a.subcategoryId === ref.subcategoryId),
      )
      .map((a) => a.jurySubject);
    const jurorSubjects = [...new Set([...assigned, ...juryScores.map((s) => s.jurySubject)])];
    const jurorNames = new Map<string, string>();
    await deps.participantDirectory.ensureAllIds(jurorSubjects);
    await mapConcurrent(jurorSubjects, 10, async (subject) => {
      const profile = await loadProfile(subject);
      jurorNames.set(subject, profile?.name?.trim() || profile?.username?.trim() || subject);
    });

    const phaseList = await loadPhases();
    const currentPhaseId = (await loadEvent())?.currentPhaseId ?? null;
    // The scope's config, else the category's (as the results use it).
    const config =
      (await deps.eventScoringConfigRepository.findScope(
        eventId,
        ref.categoryId,
        ref.subcategoryId,
      )) ??
      (ref.subcategoryId
        ? await deps.eventScoringConfigRepository.findScope(eventId, ref.categoryId, null)
        : null);
    const topNWithoutCurrentPhase =
      currentPhaseId === null && phaseList.some((p) => p.topNOnly) && config?.topN != null;

    return buildScopeProtocolData({
      scope,
      criteria: scopeResults.criteria,
      phaseOrder: new Map(phaseList.map((p) => [p.id, p.order])),
      results: scopeResults.results,
      participants,
      groupOf,
      absentCandidates: inScope.map((r) => ({
        registrationId: r.id,
        turnedIn: participationIn(r, ref.categoryId)?.turnedInAt != null,
        notComing: notComingIds.has(r.id),
      })),
      juryScores,
      jurorSubjects,
      jurorNames,
      topNWithoutCurrentPhase,
      maxExaminers: config?.maxExaminers ?? 2,
    });
  }

  return { load };
}
