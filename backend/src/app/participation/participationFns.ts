import {
  DomainError,
  type Category,
  type CategoryRepository,
  type CriterionRepository,
  type OfferedCategory,
  type Participation,
  type ParticipationRepository,
  type ParticipationView,
  type Registration,
  type RegistrationRepository,
  type ScoreRepository,
  type Subcategory,
  type SubcategoryRepository,
} from "../../core";
import {
  CancelledOperationalRegistrationError,
  LogisticsRegistrationNotFoundError,
} from "../accommodation/logisticsFns";
import { bracketsForGrade } from "../subcategory/gradeBrackets";

/** The category cannot be added as an additional participation of this person. */
export class ParticipationRuleError extends DomainError {
  readonly status = 409 as const;
}

/** The participation named in the path does not belong to this registration. */
export class ParticipationNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Участието не е намерено") {
    super(message);
  }
}

/** A category named in the request is not one of the event's. */
export class ParticipationCategoryError extends DomainError {
  readonly status = 400 as const;
}

interface RepositoryDependencies {
  registrationRepository: Pick<RegistrationRepository, "get" | "touch">;
  participationRepository: Pick<
    ParticipationRepository,
    "getAll" | "create" | "delete" | "get"
  >;
  categoryRepository: Pick<CategoryRepository, "get">;
  subcategoryRepository: Pick<SubcategoryRepository, "get" | "listByCategory">;
  criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
  scoreRepository: Pick<ScoreRepository, "getAll" | "delete">;
}

async function registrationInEvent(
  payload: { eventId: string; registrationId: string },
  dependencies: Pick<RepositoryDependencies, "registrationRepository">,
): Promise<Registration> {
  const registration = await dependencies.registrationRepository.get(
    payload.registrationId,
  );
  if (!registration || registration.eventId !== payload.eventId) {
    throw new LogisticsRegistrationNotFoundError();
  }
  return registration;
}

const isCancelled = (registration: Registration) =>
  registration.status === "cancelled_by_participant" ||
  registration.status === "cancelled_by_admin";

/** A person's participations, the main one first, with names for display. */
export async function listParticipationsFn(
  payload: { eventId: string; registrationId: string },
  dependencies: Pick<
    RepositoryDependencies,
    "registrationRepository" | "categoryRepository" | "subcategoryRepository"
  >,
): Promise<ParticipationView[]> {
  const registration = await registrationInEvent(payload, dependencies);
  return participationViews(registration.participations, dependencies);
}

export async function participationViews(
  participations: Participation[],
  dependencies: Pick<
    RepositoryDependencies,
    "categoryRepository" | "subcategoryRepository"
  >,
): Promise<ParticipationView[]> {
  const views: ParticipationView[] = [];
  for (const participation of participations) {
    const category = participation.categoryId
      ? await dependencies.categoryRepository.get(participation.categoryId)
      : null;
    const subcategory = participation.subcategoryId
      ? await dependencies.subcategoryRepository.get(participation.subcategoryId)
      : null;
    views.push({
      ...participation,
      categoryName: category?.name ?? null,
      subcategoryName: subcategory?.name ?? null,
    });
  }
  return views;
}

/**
 * The division a student's grade falls in inside a category: the one grade
 * bracket that fits. A category without brackets has none (null); one with
 * brackets and none (or more than one) fitting is refused. Non-students have
 * no division.
 */
export async function resolveDivisionFn(
  payload: {
    category: Pick<Category, "id" | "name">;
    registration: Pick<Registration, "participationRole" | "grade">;
  },
  dependencies: Pick<RepositoryDependencies, "subcategoryRepository">,
): Promise<string | null> {
  if (payload.registration.participationRole !== "student") return null;
  const brackets: Subcategory[] =
    await dependencies.subcategoryRepository.listByCategory(payload.category.id);
  if (brackets.length === 0) return null;
  const grade = payload.registration.grade;
  const fitting = grade == null ? [] : bracketsForGrade(brackets, grade);
  if (fitting.length !== 1) {
    throw new ParticipationRuleError(
      `Няма валидна състезателна група за класа на участника в категория „${payload.category.name}“`,
    );
  }
  return fitting[0]!.id;
}

/**
 * Whether the person may join the category; the division they would be in.
 * Refused (`ParticipationRuleError`) for a category they already have, a role
 * it is not open to, a category it requires that they lack, or no fitting
 * grade bracket.
 */
async function divisionForJoiningFn(
  category: Category,
  registration: Registration,
  held: Pick<Participation, "categoryId">[],
  dependencies: Pick<
    RepositoryDependencies,
    "categoryRepository" | "subcategoryRepository"
  >,
): Promise<string | null> {
  if (held.some((p) => p.categoryId === category.id)) {
    throw new ParticipationRuleError(
      `Участникът вече участва в категория „${category.name}“`,
    );
  }
  if (
    category.allowedRoles &&
    !category.allowedRoles.includes(registration.participationRole)
  ) {
    throw new ParticipationRuleError(
      `Категория „${category.name}“ не е отворена за ролята на този участник`,
    );
  }
  if (
    category.requiresCategoryId &&
    !held.some((p) => p.categoryId === category.requiresCategoryId)
  ) {
    const required = await dependencies.categoryRepository.get(
      category.requiresCategoryId,
    );
    throw new ParticipationRuleError(
      `За категория „${category.name}“ участникът първо трябва да участва в категория „${required?.name ?? "изисквана категория"}“`,
    );
  }
  return resolveDivisionFn({ category, registration }, dependencies);
}

/**
 * The event's „само допълнителна“ categories this person could be added to now:
 * what the add control offers. None for a cancelled registration.
 */
export async function offeredCategoriesFn(
  payload: { eventId: string; registrationId: string },
  dependencies: Pick<
    RepositoryDependencies,
    "registrationRepository" | "subcategoryRepository"
  > & {
    categoryRepository: Pick<CategoryRepository, "get" | "listByEvent">;
  },
): Promise<OfferedCategory[]> {
  const registration = await registrationInEvent(payload, dependencies);
  if (isCancelled(registration)) return [];
  const categories = await dependencies.categoryRepository.listByEvent(payload.eventId);
  const offered: OfferedCategory[] = [];
  for (const category of categories.filter((c) => c.additionalOnly)) {
    try {
      await divisionForJoiningFn(
        category,
        registration,
        registration.participations,
        dependencies,
      );
      offered.push({ id: category.id, name: category.name });
    } catch (error) {
      if (!(error instanceof ParticipationRuleError)) throw error;
    }
  }
  return offered;
}

/**
 * Adds an additional participation to a registration. Run it in a unit of
 * work (serializable): the checks read what the insert then changes.
 */
export async function addParticipationFn(
  payload: { eventId: string; registrationId: string; categoryId: string },
  dependencies: RepositoryDependencies,
): Promise<Participation> {
  const registration = await registrationInEvent(payload, dependencies);
  if (isCancelled(registration)) {
    throw new CancelledOperationalRegistrationError();
  }
  const category = await dependencies.categoryRepository.get(payload.categoryId);
  if (!category || category.eventId !== payload.eventId) {
    throw new ParticipationCategoryError("Категорията не принадлежи на състезанието");
  }
  const held = await dependencies.participationRepository.getAll({
    constraints: [
      { field: "registrationId", operator: "eq", value: registration.id },
    ],
  });
  const subcategoryId = await divisionForJoiningFn(
    category,
    registration,
    held,
    dependencies,
  );
  return dependencies.participationRepository.create({
    registrationId: registration.id,
    isMain: false,
    categoryId: category.id,
    subcategoryId,
  });
}

/**
 * Removes one additional participation and the person's scores on that
 * category's criteria (scores hang on registration and criterion, not on the
 * participation). Refused for the main participation, one already turned in,
 * and one another of the person's participations still requires. Run it in a
 * unit of work so the participation and the scores go together.
 */
export async function removeParticipationFn(
  payload: {
    eventId: string;
    registrationId: string;
    participationId: string;
  },
  dependencies: RepositoryDependencies,
): Promise<Participation> {
  const registration = await registrationInEvent(payload, dependencies);
  const participation = registration.participations.find(
    (p) => p.id === payload.participationId,
  );
  if (!participation) throw new ParticipationNotFoundError();
  if (isCancelled(registration)) {
    throw new CancelledOperationalRegistrationError();
  }
  await deleteAdditionalParticipations(
    registration,
    [participation],
    dependencies,
  );
  // The removed row can no longer say it changed: the desks' polls look here.
  await dependencies.registrationRepository.touch(registration.id);
  return participation;
}

/**
 * Deletes the given additional participations of a registration (the shared
 * guard and write of the remove route and of a main-category change): never
 * the main one, none turned in, and none whose category another remaining
 * participation of the person requires. Their scores go with them.
 */
export async function deleteAdditionalParticipations(
  registration: Registration,
  participations: Participation[],
  dependencies: Pick<
    RepositoryDependencies,
    "categoryRepository" | "criterionRepository" | "scoreRepository"
  > & { participationRepository: Pick<ParticipationRepository, "delete"> },
): Promise<void> {
  const removedIds = new Set(participations.map((p) => p.id));
  for (const participation of participations) {
    if (participation.isMain) {
      throw new ParticipationRuleError(
        "Основното участие не може да се премахне оттук",
      );
    }
    if (participation.turnedInAt !== null) {
      throw new ParticipationRuleError(
        "Участието има предадена работа. Първо отменете предаването",
      );
    }
  }
  const remaining = registration.participations.filter(
    (p) => !removedIds.has(p.id),
  );
  const removedCategoryIds = new Set(
    participations.map((p) => p.categoryId).filter((id): id is string => !!id),
  );
  for (const other of remaining) {
    if (!other.categoryId) continue;
    const category = await dependencies.categoryRepository.get(other.categoryId);
    if (
      category?.requiresCategoryId &&
      removedCategoryIds.has(category.requiresCategoryId)
    ) {
      throw new ParticipationRuleError(
        `Участието не може да се премахне, защото категория „${category.name}“ го изисква`,
      );
    }
  }
  for (const participation of participations) {
    await dependencies.participationRepository.delete(participation.id);
    if (!participation.categoryId) continue;
    const criteria = await dependencies.criterionRepository.listByEventCategory(
      registration.eventId,
      participation.categoryId,
    );
    if (criteria.length === 0) continue;
    const scores = await dependencies.scoreRepository.getAll({
      constraints: [
        { field: "registrationId", operator: "eq", value: registration.id },
        {
          field: "criterionId",
          operator: "in",
          value: criteria.map((c) => c.id),
        },
      ],
    });
    for (const score of scores) {
      await dependencies.scoreRepository.delete(score.id);
    }
  }
}
