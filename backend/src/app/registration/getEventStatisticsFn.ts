import {
  DomainError,
  type Category,
  type CategoryRepository,
  type EventRepository,
  type ParticipantDirectory,
  type ParticipationRole,
  type RegistrationRepository,
  type SubcategoryRepository,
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
  /** Category name for students; participation role code for everyone else. */
  category: string | null;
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

  constructor(message = "Event not found") {
    super(message);
  }
}

export class InvalidEventStatisticsIdError extends DomainError {
  readonly status = 400 as const;

  constructor() {
    super("Invalid event id");
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PARTICIPANT_LOOKUP_CONCURRENCY = 15;

interface Payload {
  eventId: string;
}

interface Dependencies {
  eventRepository: EventRepository;
  registrationRepository: RegistrationRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  participantDirectory: ParticipantDirectory;
}

const roles: ParticipationRole[] = [
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
];

async function resolveCategories(
  eventId: string,
  eventTypeId: string | null,
  categoryRepository: CategoryRepository,
): Promise<Category[]> {
  const eventCategories = await categoryRepository.listByEvent(eventId);
  if (eventCategories.length > 0 || !eventTypeId) return eventCategories;
  return categoryRepository.listByEventType(eventTypeId);
}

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
 * Safe statistics projection for one event. Every count and participant row derives
 * from the same confirmed-only registration collection.
 */
export async function getEventStatisticsFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<EventStatistics> {
  if (!UUID_REGEX.test(payload.eventId)) {
    throw new InvalidEventStatisticsIdError();
  }

  const {
    eventRepository,
    registrationRepository,
    categoryRepository,
    subcategoryRepository,
    participantDirectory,
  } = dependencies;

  const event = await eventRepository.get(payload.eventId);
  if (!event || event.status === "draft") {
    throw new EventStatisticsNotFoundError();
  }

  const registrations = await registrationRepository.listByEvent(
    payload.eventId,
  );
  const confirmedRegistrations = registrations.filter(
    (registration) => registration.status === "confirmed",
  );

  const categories = await resolveCategories(
    event.id,
    event.eventTypeId,
    categoryRepository,
  );
  const categoryConfigurations = await Promise.all(
    categories.map(async (category) => ({
      category,
      gradeGroups: await subcategoryRepository.listByCategory(category.id),
    })),
  );
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.name]),
  );

  const roleCounts = new Map<ParticipationRole, number>(
    roles.map((role) => [role, 0]),
  );
  const settlementCounts = new Map<string, number>();
  for (const registration of confirmedRegistrations) {
    roleCounts.set(
      registration.participationRole,
      (roleCounts.get(registration.participationRole) ?? 0) + 1,
    );

    if (registration.settlement?.trim()) {
      settlementCounts.set(
        registration.settlement,
        (settlementCounts.get(registration.settlement) ?? 0) + 1,
      );
    }
  }

  const categoryTotals = new Map<string, number>();
  const subcategoryCounts = new Map<string, number>();
  for (const registration of confirmedRegistrations) {
    if (
      registration.participationRole === "student" &&
      registration.categoryId
    ) {
      categoryTotals.set(
        registration.categoryId,
        (categoryTotals.get(registration.categoryId) ?? 0) + 1,
      );
      if (registration.subcategoryId) {
        const key = `${registration.categoryId}:${registration.subcategoryId}`;
        subcategoryCounts.set(key, (subcategoryCounts.get(key) ?? 0) + 1);
      }
    }
  }

  const categoryStatistics = categoryConfigurations.map(
    ({ category, gradeGroups }): EventCategoryStatistics => ({
      name: category.name,
      total: categoryTotals.get(category.id) ?? 0,
      gradeGroups: gradeGroups.map((gradeGroup) => ({
        name: gradeGroup.name,
        count: subcategoryCounts.get(`${category.id}:${gradeGroup.id}`) ?? 0,
      })),
    }),
  );

  const participants = await mapConcurrent(
    confirmedRegistrations,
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
        category:
          registration.participationRole === "student"
            ? (categoryNames.get(registration.categoryId ?? "") ?? null)
            : registration.participationRole,
        isConfirmed: true,
      };
    },
  );
  participants.sort(compareParticipantNames);

  return {
    event: { name: event.name, slug: event.slug },
    summary: {
      totalParticipants: confirmedRegistrations.length,
      schoolCount: new Set(
        confirmedRegistrations
          .map((registration) => registration.schoolId)
          .filter((schoolId): schoolId is string => schoolId !== null),
      ).size,
      settlementCount: new Set(
        confirmedRegistrations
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
