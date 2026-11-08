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
