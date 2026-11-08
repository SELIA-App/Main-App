import {
  DomainError,
  type Category,
  type CategoryRepository,
  type CriterionRepository,
  type EventScoringConfigRepository,
  type RegistrationRepository,
  type SetCategoryGroupingBody,
  mainParticipation,
} from "../../core";
import { isActive } from "./scoringUnit";
import { EventCategoryNotFoundError } from "./syncCriteria";

/** The kind of a category cannot change once anything in it is turned in. */
export class CategoryKindLockedError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "В категорията вече има предадени работи, затова тя не може да смени вида си (индивидуална или групова).",
  ) {
    super(message);
  }
}

/** A group category has category-level criteria and settings only. */
export class GroupCategorySubcategorySettingsError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Груповата категория има само критерии и настройки за цялата категория, не за подкатегория.",
  ) {
    super(message);
  }
}

/**
 * Makes a category individual or group (Оценяване → Настройка) and sets its
 * max group size and group-forming deadline. The kind does not change once
 * anything in the category is turned in, and a group category may have no
 * subcategory criteria or settings (ADR 0013).
 */
export async function setCategoryGroupingFn(
  payload: { eventId: string; categoryId: string; body: SetCategoryGroupingBody },
  deps: {
    categoryRepository: Pick<CategoryRepository, "get" | "update">;
    registrationRepository: Pick<RegistrationRepository, "listByEvent">;
    criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
    eventScoringConfigRepository: Pick<EventScoringConfigRepository, "listByEvent">;
  },
): Promise<Category> {
  const { eventId, categoryId, body } = payload;
  const category = await deps.categoryRepository.get(categoryId);
  if (!category || category.eventId !== eventId) {
    throw new EventCategoryNotFoundError();
  }
  if (body.isGroup !== category.isGroup) {
    const turnedIn = (await deps.registrationRepository.listByEvent(eventId)).some(
      (r) =>
        isActive(r) &&
        mainParticipation(r).categoryId === categoryId &&
        mainParticipation(r).turnedInAt !== null,
    );
    if (turnedIn) throw new CategoryKindLockedError();
  }
  if (body.isGroup) {
    await assertNoSubcategorySettings(eventId, categoryId, deps);
  }
  const updated = await deps.categoryRepository.update(categoryId, {
    isGroup: body.isGroup,
    maxGroupSize: body.maxGroupSize,
    groupFormingDeadline: body.groupFormingDeadline
      ? new Date(body.groupFormingDeadline)
      : null,
  });
  return updated ?? category;
}

async function assertNoSubcategorySettings(
  eventId: string,
  categoryId: string,
  deps: {
    criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
    eventScoringConfigRepository: Pick<EventScoringConfigRepository, "listByEvent">;
  },
): Promise<void> {
  const criteria = await deps.criterionRepository.listByEventCategory(
    eventId,
    categoryId,
  );
  const configs = await deps.eventScoringConfigRepository.listByEvent(eventId);
  if (
    criteria.some((c) => c.subcategoryId !== null) ||
    configs.some((c) => c.categoryId === categoryId && c.subcategoryId !== null)
  ) {
    throw new GroupCategorySubcategorySettingsError();
  }
}

/**
 * Refuses a subcategory criterion or setting for a group category. Pass the
 * scope the write would land on.
 */
export async function assertSubcategoryScopeAllowed(
  scope: { categoryId: string; subcategoryId?: string | null },
  deps: { categoryRepository: Pick<CategoryRepository, "get"> },
): Promise<void> {
  if (!scope.subcategoryId) return;
  const category = await deps.categoryRepository.get(scope.categoryId);
  if (category?.isGroup) throw new GroupCategorySubcategorySettingsError();
}
