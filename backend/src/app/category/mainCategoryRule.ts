import {
  DomainError,
  type Category,
  type CategoryRepository,
} from "../../core";

/** An „само допълнителна“ category was set as someone's main one. */
export class AdditionalOnlyCategoryError extends DomainError {
  readonly status = 400 as const;
  constructor(categoryName: string) {
    super(
      `Категория „${categoryName}“ е само допълнителна и не може да бъде основна категория`,
    );
  }
}

/**
 * The one rule every writer of a main category runs: an `additionalOnly`
 * category can never become one. A category the main participation already
 * has (`currentCategoryId`) is left alone, so an unrelated edit of a
 * registration that holds such a legacy value is not rejected. A missing
 * category is not this rule's concern (callers check ownership themselves).
 */
export function assertMainCategoryAllowed(
  category: Pick<Category, "id" | "name" | "additionalOnly"> | null | undefined,
  currentCategoryId: string | null = null,
): void {
  if (!category?.additionalOnly) return;
  if (category.id === currentCategoryId) return;
  throw new AdditionalOnlyCategoryError(category.name);
}

/** {@link assertMainCategoryAllowed}, looking the category up by id. */
export async function assertMainCategoryIdAllowedFn(
  payload: { categoryId: string | null | undefined; currentCategoryId?: string | null },
  dependencies: { categoryRepository: Pick<CategoryRepository, "get"> },
): Promise<void> {
  if (!payload.categoryId) return;
  if (payload.categoryId === payload.currentCategoryId) return;
  assertMainCategoryAllowed(
    await dependencies.categoryRepository.get(payload.categoryId),
    payload.currentCategoryId ?? null,
  );
}

/**
 * A main category was set on someone who is not a student. Their main
 * participation is the certificate for taking part and stays empty; a category
 * they compete in is an additional participation.
 */
export class NonStudentMainCategoryError extends DomainError {
  readonly status = 400 as const;
  constructor(roleChanged = false) {
    super(
      roleChanged
        ? "Участникът има основна категория. Първо я премахнете, за да смените ролята му; категорията може да остане като допълнителна."
        : "Само ученици имат основна категория. За другите участници добавете категорията от „Допълнителни категории“ на картата на участника.",
    );
  }
}

/**
 * The one rule every writer of a main category runs for the role: only a
 * student has a main category. A person who already holds this role and this
 * category (an old value) is left alone, so an unrelated edit is not rejected;
 * a change of role to a non-student with a category is refused until the
 * category is cleared.
 */
export function assertMainCategoryFitsRole(
  next: { participationRole: string; categoryId?: string | null },
  current?: { participationRole: string; categoryId: string | null },
): void {
  if (next.participationRole === "student" || !next.categoryId) return;
  if (
    current &&
    current.participationRole === next.participationRole &&
    current.categoryId === next.categoryId
  ) {
    return;
  }
  throw new NonStudentMainCategoryError(
    current !== undefined && current.participationRole !== next.participationRole,
  );
}
