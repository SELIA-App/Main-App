import {
  abbreviatedFullName,
  DomainError,
  fieldGroupsFor,
  isIncompleteRegistration,
  replacementIdsOf,
  type CategoryLabelRepository,
  type EventTeamRepository,
  type JuryAssignmentRepository,
  type ParticipantGroupRepository,
  isBoardingOnly,
  isTravelOnlyByBoarding,
  type FieldGroup,
  type ParticipantList,
  type ParticipantProfile,
  type ParticipantRow,
  type Registration,
  type RegistrationStatus,
  mainParticipation,
  turnInParticipationsOf,
} from "../../core";
import {
  listOperationalParticipantsFn,
  type OperationalParticipant,
} from "../accommodation/viewFns";
import { loadChosenLabelsFn } from "../category/categoryLabelFns";
import { findEscortedBusFn } from "../accommodation/escortFns";
import {
  getCategoryResultsFn,
  getSubcategoryResultsFn,
} from "../scoring/getCategoryResultsFn";
import { mapConcurrent } from "../shared/mapConcurrent";

/** Only `events:admin` may list cancelled registrations. */
export class CancelledParticipantsAccessError extends DomainError {
  readonly status = 403 as const;
  constructor(message = "Отказалите се участници са видими само за администратор на събитията") {
    super(message);
  }
}

type Dependencies = Parameters<typeof listOperationalParticipantsFn>[1] &
  Parameters<typeof getCategoryResultsFn>[1] & {
    eventTeamRepository: Pick<EventTeamRepository, "listByEvent">;
    categoryLabelRepository: Pick<CategoryLabelRepository, "listByIds">;
    juryAssignmentRepository: Pick<JuryAssignmentRepository, "listByEvent">;
    participantGroupRepository: Pick<
      ParticipantGroupRepository,
      "getAll" | "listByEventCategory"
    >;
  };

interface Payload {
  eventId: string;
  /** The caller's permissions; they decide the field groups. */
  scopes: readonly string[];
  /** The caller's Logto subject (an escort sees only their coach). */
  subject: string;
  includeCancelled: boolean;
}

const STATUS_ORDER: Record<RegistrationStatus, number> = {
  confirmed: 0,
  waitlisted: 1,
  cancelled_by_participant: 2,
  cancelled_by_admin: 3,
};

const isActive = (registration: Registration) =>
  registration.status === "confirmed" || registration.status === "waitlisted";

/**
 * The one participant list (ADR 0002, plan §4a): an event's registrations,
 * each carrying only the field groups the caller's permissions unlock.
 * Active registrations by default; cancelled ones on request, `events:admin`
 * only. Data behind a group is loaded only when some group needs it. The
 * `attended` of the Certificates, Turn-in and admin groups is derived from the
 * Registry's arrival.
 */
export async function listParticipantsFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<ParticipantList> {
  const groups = fieldGroupsFor(payload.scopes);
  const has = (group: FieldGroup) => groups.includes(group);
  if (payload.includeCancelled && !has("admin")) {
    throw new CancelledParticipantsAccessError();
  }

  const registrations = (
    await dependencies.registrationRepository.listByEvent(payload.eventId)
  )
    .filter((registration) => payload.includeCancelled || isActive(registration))
    .sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );

  const hasOperational =
    has("travel") || has("accommodation") || has("admin");

  // Certificates and turn-in need only the arrival, not the historical substitutions.
  const operationalView =
    hasOperational || has("certificates") || has("turnIn")
      ? await listOperationalParticipantsFn(
          { eventId: payload.eventId },
          dependencies,
        )
      : null;

  const operational = new Map<string, OperationalParticipant>();
  if (operationalView) {
    for (const row of operationalView.participants) {
      operational.set(row.registration.id, row);
    }
    for (const row of operationalView.historicalSubstitutions) {
      operational.set(row.registration.id, row);
    }
  }

  // The turn-in desk names each participant's group.
  const groupNames = new Map(
    has("turnIn")
      ? (
          await dependencies.participantGroupRepository.getAll({
            constraints: [
              { field: "eventId", operator: "eq", value: payload.eventId },
            ],
          })
        ).map((group) => [group.id, group.name])
      : [],
  );

  // Its label, for the groups screen; only the labels someone chose are read.
  const chosenLabels = has("turnIn")
    ? await loadChosenLabelsFn(registrations, dependencies)
    : new Map();

  const historicalRegistrations = hasOperational
    ? (operationalView?.historicalSubstitutions.map((h) => h.registration) ?? [])
    : [];

  // Who came by a Substitution: their registration may still be incomplete.
  const replacementIds = replacementIdsOf(
    (operationalView?.historicalSubstitutions ?? []).map((row) => row.registration),
  );

  const registrationsToLoad = [...registrations, ...historicalRegistrations];
  const profiles = await loadProfiles(registrationsToLoad, dependencies);
  const schools = await loadSchools(registrationsToLoad, dependencies);
  const ranks = has("certificates")
    ? await loadRanks(payload.eventId, registrations, dependencies)
    : new Map<string, ParticipationRank>();
  // Every row names its additional categories, so the names are always read.
  const categoryNames = new Map(
    (await dependencies.categoryRepository.listByEvent(payload.eventId)).map(
      (category) => [category.id, category.name],
    ),
  );
  const teamOrJury = has("certificates")
    ? await loadTeamOrJury(payload.eventId, dependencies)
    : new Set<string>();

  const buildParticipantRow = (registration: Registration): ParticipantRow => {
    const profile = profiles.get(registration.logtoSubject) ?? null;
    const view = operational.get(registration.id);
    const guardianProfile = registration.guardianSubject
      ? (profiles.get(registration.guardianSubject) ?? null)
      : null;
    const school = registration.schoolId
      ? schools.get(registration.schoolId)
      : undefined;

    const row: ParticipantRow = {
      id: registration.id,
      basics: {
        code: registration.code,
        name: profile?.name ?? null,
        givenName: profile?.givenName ?? null,
        middleName: profile?.middleName ?? null,
        familyName: profile?.familyName ?? null,
        shortName: profile ? abbreviatedFullName(profile) : null,
        participationRole: registration.participationRole,
        school: school ?? null,
        settlement: registration.settlement,
        grade: registration.grade,
        categoryId: mainParticipation(registration).categoryId,
        subcategoryId: mainParticipation(registration).subcategoryId,
        additionalCategories: additionalCategoriesOf(registration, categoryNames),
        status: registration.status,
      },
    };
    if (has("travel")) {
      row.travel = {
        phone: profile?.phone ?? null,
        guardian: registration.guardianSubject
          ? {
              subject: registration.guardianSubject,
              name: guardianProfile?.name ?? null,
            }
          : null,
        transportationType: registration.transportationType,
        transportationOptions: registration.transportationOptions,
        hotel: view?.hotel ?? null,
        bus: view?.bus ?? null,
        travelGroup: view?.travelGroup
          ? { id: view.travelGroup.id, name: view.travelGroup.name }
          : null,
        boardedAt: view?.logistics.boardedAt ?? null,
        willAttend: view?.logistics.willAttend ?? true,
        logisticsCallStatus: view?.logistics.logisticsCallStatus ?? "not_called",
        transportStatus: view?.payment.transportStatus ?? null,
        cancellationReason: registration.cancellationReason,
        incomplete: isIncompleteRegistration(
          registration,
          profile,
          replacementIds.has(registration.id),
        ),
      };
    }
    if (has("accommodation")) {
      const logistics = view?.logistics;
      row.accommodation = {
        accommodationType: registration.accommodationType,
        travelGroup: view?.travelGroup ?? null,
        room: view?.room ?? null,
        accommodationStatus: view?.payment.accommodationStatus ?? null,
        willAttend: logistics?.willAttend ?? true,
        callStatus: logistics?.callStatus ?? "not_called",
        note: logistics?.note ?? null,
        arrivedAt: logistics?.arrivedAt ?? null,
        badgeIssuedAt: logistics?.badgeIssuedAt ?? null,
        arrivalStatus: logistics?.status ?? "not_boarded",
        cancellationReason: registration.cancellationReason,
      };
    }
    if (has("personal")) {
      row.personal = {
        email: profile?.email ?? null,
        username: profile?.username ?? null,
        birthdate: profile?.birthdate ?? null,
        gender: profile?.gender ?? null,
        diet: registration.diet,
        tshirtSize: registration.tshirtSize,
        tshirtGender: registration.tshirtGender,
        guardianType: registration.guardianType,
        guardianName: registration.guardianName,
        guardianPhoneNumber: registration.guardianPhoneNumber,
        guardianPhone: guardianProfile?.phone ?? null,
        payment: registration.payment,
        region: registration.region,
        parentName: registration.parentName,
        parentPhoneNumber: registration.parentPhoneNumber,
        teacherSubject:
          typeof profile?.customData.teacherSubject === "string"
            ? profile.customData.teacherSubject
            : null,
      };
    }
    if (has("certificates")) {
      const participations = registration.participations.map((p) => {
        const rank = ranks.get(rankKey(registration.id, p.categoryId));
        return {
          id: p.id,
          isMain: p.isMain,
          categoryId: p.categoryId,
          categoryName: p.categoryId ? (categoryNames.get(p.categoryId) ?? null) : null,
          subcategoryId: p.subcategoryId,
          certificateStatus: p.certificateStatus,
          rank: rank?.rank ?? null,
          laureate: rank?.laureate ?? false,
        };
      });
      const main = participations[0]!;
      row.certificates = {
        certificateStatus: main.certificateStatus,
        rank: main.rank,
        laureate: main.laureate,
        participations,
        attended: view?.logistics.arrivedAt != null,
        teamOrJury: teamOrJury.has(registration.logtoSubject),
      };
    }
    if (has("turnIn")) {
      const groupId = mainParticipation(registration).participantGroupId;
      row.turnIn = {
        turnedInAt: mainParticipation(registration).turnedInAt,
        attended: view?.logistics.arrivedAt != null,
        willAttend: view?.logistics.willAttend ?? true,
        participantGroup: groupId
          ? { id: groupId, name: groupNames.get(groupId) ?? "" }
          : null,
        participations: turnInParticipationsOf(registration, groupNames, chosenLabels),
      };
    }
    if (has("awards")) {
      row.awards = { guardian: awardsGuardianOf(registration, guardianProfile) };
    }
    if (has("admin")) {
      const canceller =
        registration.status === "cancelled_by_admin" &&
        registration.cancelledBySubject
          ? profiles.get(registration.cancelledBySubject)
          : undefined;
      row.admin = {
        logtoSubject: registration.logtoSubject,
        attended: view?.logistics.arrivedAt != null,
        participantGroupId: mainParticipation(registration).participantGroupId,
        categoryLabelId: mainParticipation(registration).categoryLabelId,
        cancellationReason: registration.cancellationReason,
        cancelledAt: registration.cancelledAt,
        cancelledBySubject: registration.cancelledBySubject,
        cancelledByName: canceller?.name ?? null,
        createdAt: registration.createdAt,
        updatedAt: registration.updatedAt,
      };
    }
    return row;
  };

  let rows = registrations.map(buildParticipantRow);
  let historicalSubstitutions = historicalRegistrations.map(buildParticipantRow);

  // An escort's Travel covers only the coach they escort: without another way
  // into the list they see just its passengers; with one (e.g. the turn-in
  // desk) they still see every row, but Travel only on its passengers.
  if (isTravelOnlyByBoarding(payload.scopes)) {
    const passengers = await escortedPassengers(payload, dependencies);
    const onCoach = (row: ParticipantRow) => passengers.has(row.id);
    rows = isBoardingOnly(payload.scopes)
      ? rows.filter(onCoach)
      : rows.map((row) => (onCoach(row) ? row : withoutTravel(row)));
    historicalSubstitutions = historicalSubstitutions.filter(onCoach);
  }

  return {
    groups,
    participants: rows,
    ...(hasOperational ? { historicalSubstitutions } : {}),
  };
}

/** The names of a registration's additional categories, in the order they were added. */
export function additionalCategoriesOf(
  registration: Pick<Registration, "participations">,
  categoryNames: ReadonlyMap<string, string>,
): ParticipantRow["basics"]["additionalCategories"] {
  return registration.participations.flatMap((participation) =>
    !participation.isMain && participation.categoryId
      ? [
          {
            participationId: participation.id,
            categoryId: participation.categoryId,
            name: categoryNames.get(participation.categoryId) ?? "—",
          },
        ]
      : [],
  );
}

/** The passengers of the coach the caller escorts (none without a coach). */
async function escortedPassengers(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Set<string>> {
  const bus = await findEscortedBusFn(
    { eventId: payload.eventId, subject: payload.subject },
    dependencies,
  );
  if (!bus) return new Set();
  return new Set(
    (await dependencies.busAssignmentRepository.listByBus(bus.id)).map(
      (assignment) => assignment.registrationId,
    ),
  );
}

function withoutTravel(row: ParticipantRow): ParticipantRow {
  const { travel: _travel, ...rest } = row;
  return rest;
}

/** The first and last word of a typed name („Иван Петров Иванов“ → „Иван Иванов“). */
function twoNames(name: string | null | undefined): string | null {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length === 0) return null;
  return words.length === 1 ? words[0]! : `${words[0]} ${words.at(-1)}`;
}

/**
 * Who accompanies a participant, for the awards: the guardian's account when
 * linked (given and family name), otherwise the name typed in the
 * registration (for a parent, the parent from the form). None when the
 * participant travels alone or no name is known.
 */
function awardsGuardianOf(
  registration: Registration,
  guardianProfile: ParticipantProfile | null,
): NonNullable<ParticipantRow["awards"]>["guardian"] {
  const type = registration.guardianType;
  if (!type || type === "standalone") return null;
  const fromProfile = guardianProfile
    ? [guardianProfile.givenName?.trim(), guardianProfile.familyName?.trim()]
        .filter(Boolean)
        .join(" ") || twoNames(guardianProfile.name)
    : null;
  const name =
    fromProfile ||
    twoNames(registration.guardianName) ||
    (type === "parent" ? twoNames(registration.parentName) : null);
  return name ? { type, name } : null;
}

/** Subjects on the event's team or with a jury assignment in it. */
async function loadTeamOrJury(
  eventId: string,
  dependencies: Dependencies,
): Promise<Set<string>> {
  const [team, jury] = await Promise.all([
    dependencies.eventTeamRepository.listByEvent(eventId),
    dependencies.juryAssignmentRepository.listByEvent(eventId),
  ]);
  return new Set([
    ...team.map((member) => member.memberSubject),
    ...jury.map((assignment) => assignment.jurySubject),
  ]);
}

/** Profiles of participants, guardians and cancelling admins, one per subject. */
async function loadProfiles(
  registrations: Registration[],
  dependencies: Dependencies,
): Promise<Map<string, ParticipantProfile | null>> {
  const subjects = [
    ...new Set(
      registrations.flatMap((registration) => [
        registration.logtoSubject,
        ...(registration.guardianSubject ? [registration.guardianSubject] : []),
        ...(registration.status === "cancelled_by_admin" &&
        registration.cancelledBySubject
          ? [registration.cancelledBySubject]
          : []),
      ]),
    ),
  ];
  await dependencies.participantDirectory.ensureAllIds(subjects);
  return new Map(
    await mapConcurrent(
      subjects,
      10,
      async (subject) =>
        [
          subject,
          await dependencies.participantDirectory
            .findById(subject)
            .catch(() => null),
        ] as const,
    ),
  );
}

async function loadSchools(
  registrations: Registration[],
  dependencies: Dependencies,
): Promise<Map<string, { id: string; name: string; settlement: string }>> {
  const ids = [
    ...new Set(
      registrations
        .map((registration) => registration.schoolId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const schools = await Promise.all(
    ids.map((id) => dependencies.schoolRepository.get(id)),
  );
  return new Map(
    schools
      .filter((school) => school !== null)
      .map((school) => [
        school.id,
        {
          id: school.id,
          name: school.shortName?.trim() || school.fullName,
          settlement: school.settlement,
        },
      ]),
  );
}

interface ParticipationRank {
  rank: number | null;
  laureate: boolean;
}

const rankKey = (registrationId: string, categoryId: string | null) =>
  `${registrationId}:${categoryId ?? ""}`;

/**
 * Rank and laureate per participation (registration and category). A division
 * has its own ranking, so someone in one is ranked within it; a group category
 * is ranked as a whole. Computed once per scope. A group that awaits a fix has
 * no place.
 */
async function loadRanks(
  eventId: string,
  registrations: Registration[],
  dependencies: Dependencies,
): Promise<Map<string, ParticipationRank>> {
  const participations = registrations.flatMap((r) => r.participations);
  const categoryIds = [
    ...new Set(
      participations
        .map((p) => p.categoryId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const groupCategories = new Set(
    (
      await mapConcurrent(categoryIds, 4, (id) =>
        dependencies.categoryRepository.get(id),
      )
    )
      .filter((category) => category?.isGroup === true)
      .map((category) => category!.id),
  );
  const scopes = new Map<
    string,
    { categoryId: string; subcategoryId: string | null }
  >();
  for (const { categoryId, subcategoryId } of participations) {
    if (categoryId === null) continue;
    const division = groupCategories.has(categoryId) ? null : subcategoryId;
    scopes.set(`${categoryId}|${division ?? ""}`, {
      categoryId,
      subcategoryId: division,
    });
  }
  // Whole-category scopes first: they include people in a division, whose own
  // division's result must be the one that stays.
  const ordered = [...scopes.values()].sort(
    (a, b) => Number(a.subcategoryId !== null) - Number(b.subcategoryId !== null),
  );
  const ranks = new Map<string, ParticipationRank>();
  const computed = await mapConcurrent(
    ordered,
    4,
    async ({ categoryId, subcategoryId }) => ({
      categoryId,
      scope: subcategoryId
        ? await getSubcategoryResultsFn({ eventId, subcategoryId }, dependencies)
        : await getCategoryResultsFn({ eventId, categoryId }, dependencies),
    }),
  );
  for (const { categoryId, scope } of computed) {
    const laureates = new Set(scope.results.topNRegistrationIds);
    const awaitingFix = new Set(
      scope.groups
        .filter((group) => group.awaitingFix)
        .flatMap((group) => group.registrationIds),
    );
    for (const participant of scope.results.participants) {
      ranks.set(rankKey(participant.registrationId, categoryId), {
        rank: awaitingFix.has(participant.registrationId) ? null : participant.rank,
        laureate: laureates.has(participant.registrationId),
      });
    }
  }
  return ranks;
}
