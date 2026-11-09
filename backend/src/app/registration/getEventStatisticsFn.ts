import {
  DomainError,
  type CategoryRepository,
  type EventRepository,
  type ParticipantDirectory,
  type ParticipationRole,
  type Registration,
  type RegistrationRepository,
  type SubcategoryRepository,
  mainParticipation,
} from "../../core";
import { mapConcurrent } from "../shared/mapConcurrent";

export interface EventStatisticsSummary {
  totalParticipants: number;
  schoolCount: number;
  settlementCount: number;
}

export interface EventRoleCount {
  role: ParticipationRole;
  count: number;
}

export interface EventSettlementCount {
  settlement: string;
  count: number;
}

export interface EventGradeGroupCount {
  name: string;
  count: number;
}

export interface EventCategoryStatistics {
  name: string;
  total: number;
  gradeGroups: EventGradeGroupCount[];
}

export interface EventStatisticsParticipant {
  givenName: string | null;
  /** Middle-name initial only (e.g. "И."), never the full middle name. */
  middleName: string | null;
  familyName: string | null;
  settlement: string | null;
  grade: number | null;
  /** Category name for students; participation role name for everyone else. */
  category: string | null;
  /** False for waitlisted and cancelled registrations, which no count includes. */
  isConfirmed: boolean;
}

export interface EventStatistics {
  event: {
    name: string;
    slug: string;
  };
  summary: EventStatisticsSummary;
  byRole: EventRoleCount[];
  bySettlement: EventSettlementCount[];
  categories: EventCategoryStatistics[];
  participants: EventStatisticsParticipant[];
}

export class EventStatisticsNotFoundError extends DomainError {
  readonly status = 404 as const;

  constructor(message = "Състезанието не е намерено") {
    super(message);
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PARTICIPANT_LOOKUP_CONCURRENCY = 15;

interface Payload {
  idOrSlug: string;
}

interface Dependencies {
  eventRepository: EventRepository;
  registrationRepository: RegistrationRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  participantDirectory: ParticipantDirectory;
}

// Drivers are counted towards chaperones and not returned as a separate role.
const roles: ParticipationRole[] = [
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
];

function compareParticipantNames(
  left: EventStatisticsParticipant,
  right: EventStatisticsParticipant,
): number {
  if (left.givenName === null && right.givenName !== null) return 1;
  if (left.givenName !== null && right.givenName === null) return -1;

  const byGivenName = (left.givenName ?? "").localeCompare(
    right.givenName ?? "",
  );
  if (byGivenName !== 0) return byGivenName;

  if (left.familyName === null && right.familyName !== null) return 1;
  if (left.familyName !== null && right.familyName === null) return -1;
  return (left.familyName ?? "").localeCompare(right.familyName ?? "");
}

/**
 * Someone who cancelled and registered again has several rows for the event;
 * only their most recently created registration is kept.
 */
function latestPerSubject(registrations: Registration[]): Registration[] {
  const latest = new Map<string, Registration>();
  for (const registration of registrations) {
    const current = latest.get(registration.logtoSubject);
    if (!current || registration.createdAt > current.createdAt) {
      latest.set(registration.logtoSubject, registration);
    }
  }
  return [...latest.values()];
}

/**
 * Statistics for one event, from each participant's latest registration. The
 * counts include only confirmed registrations; the participant rows list every
 * status (`confirmed`, `waitlisted`, or cancelled), flagged with `isConfirmed`.
 */
export async function getEventStatisticsFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<EventStatistics> {
  const {
    eventRepository,
    registrationRepository,
    categoryRepository,
    subcategoryRepository,
    participantDirectory,
  } = dependencies;

  // The path segment accepts either the event UUID or its slug.
  const event = UUID_REGEX.test(payload.idOrSlug)
    ? await eventRepository.get(payload.idOrSlug)
    : await eventRepository.findBySlug(payload.idOrSlug);
  if (!event || event.status === "draft") {
    throw new EventStatisticsNotFoundError();
  }

  const registrations = latestPerSubject(
    await registrationRepository.listByEvent(event.id),
  );
  const confirmed = registrations.filter(
    (registration) => registration.status === "confirmed",
  );

  const categories = await categoryRepository.listByEvent(event.id);
  const categoryConfigurations = await Promise.all(
    categories.map(async (category) => ({
      category,
      gradeGroups: await subcategoryRepository.listByCategory(category.id),
    })),
  );
  // Names of the categories the public may see; a hidden one has no name here.
  const categoryNames = new Map(
    categories
      .filter((category) => !category.hiddenFromPublic)
      .map((category) => [category.id, category.name]),
  );

  const roleCounts = new Map<ParticipationRole, number>(
    roles.map((role) => [role, 0]),
  );
  const settlementCounts = new Map<string, number>();
  for (const registration of confirmed) {
    const role: ParticipationRole =
      registration.participationRole === "driver"
        ? "chaperone"
        : registration.participationRole;
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);

    if (registration.settlement?.trim()) {
      settlementCounts.set(
        registration.settlement,
        (settlementCounts.get(registration.settlement) ?? 0) + 1,
      );
    }
  }

  // A person counts once in a category, whether it is their main one or an
  // additional one. Only students hold a main category in the count (as
  // before); an additional category counts whoever takes part, of any role, and
  // that never reaches `byRole` or `summary`, which count each person once.
  const categoryTotals = new Map<string, number>();
  const subcategoryCounts = new Map<string, number>();
  for (const registration of confirmed) {
    for (const participation of registration.participations) {
      const { categoryId, subcategoryId } = participation;
      if (!categoryId) continue;
      if (participation.isMain && registration.participationRole !== "student") {
        continue;
      }
      categoryTotals.set(categoryId, (categoryTotals.get(categoryId) ?? 0) + 1);
      if (subcategoryId) {
        const key = `${categoryId}:${subcategoryId}`;
        subcategoryCounts.set(key, (subcategoryCounts.get(key) ?? 0) + 1);
      }
    }
  }

  // A category hidden from public data is left out entirely, divisions included.
  const categoryStatistics = categoryConfigurations
    .filter(({ category }) => !category.hiddenFromPublic)
    .map(
    ({ category, gradeGroups }): EventCategoryStatistics => ({
      name: category.name,
      total: categoryTotals.get(category.id) ?? 0,
      gradeGroups: gradeGroups.map((gradeGroup) => ({
        name: gradeGroup.name,
        count: subcategoryCounts.get(`${category.id}:${gradeGroup.id}`) ?? 0,
      })),
    }),
  );

  await participantDirectory.ensureAllIds(registrations.map(r => r.logtoSubject));

  const participants = await mapConcurrent(
    registrations,
    PARTICIPANT_LOOKUP_CONCURRENCY,
    async (registration): Promise<EventStatisticsParticipant> => {
      const participant = await participantDirectory.findById(
        registration.logtoSubject,
      );
      const middleName = participant?.middleName?.trim();
      return {
        givenName: participant?.givenName ?? null,
        middleName: middleName ? `${middleName.charAt(0)}.` : null,
        familyName: participant?.familyName ?? null,
        settlement: registration.settlement,
        grade: registration.grade,
        category: getCategoryName(
          registration.participationRole,
          mainParticipation(registration).categoryId,
          categoryNames,
        ),
        isConfirmed: registration.status === "confirmed",
      };
    },
  );
  participants.sort(compareParticipantNames);

  return {
    event: { name: event.name, slug: event.slug },
    summary: {
      totalParticipants: confirmed.length,
      schoolCount: new Set(
        confirmed
          .map((registration) => registration.schoolId)
          .filter(
            (schoolId): schoolId is string =>
              schoolId !== null && schoolId.trim().length > 0,
          ),
      ).size,
      settlementCount: new Set(
        confirmed
          .map((registration) => registration.settlement)
          .filter(
            (settlement): settlement is string =>
              settlement !== null && settlement.trim().length > 0,
          ),
      ).size,
    },
    byRole: roles.map((role) => ({
      role,
      count: roleCounts.get(role) ?? 0,
    })),
    bySettlement: [...settlementCounts.entries()]
      .map(([settlement, count]) => ({ settlement, count }))
      .sort(
        (left, right) =>
          right.count - left.count ||
          left.settlement.localeCompare(right.settlement),
      ),
    categories: categoryStatistics,
    participants,
  };
}

function getCategoryName(
  participationRole: Registration["participationRole"],
  categoryId: string | null,
  categoryNames: Map<string, string>,
): string | null {
  const roleName =
    participationRole === "driver" ? "chaperone" : participationRole;
  if (roleName === "student") {
    return categoryNames.get(categoryId ?? "") ?? null;
  }
  switch (roleName) {
    case "teacher":
      return "Учител";
    case "director":
      return "Директор";
    case "parent":
      return "Родител";
    case "chaperone":
      return "Придружител";
    default:
      return roleName;
  }
}
