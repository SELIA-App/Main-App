/**
 * Categories a person can take as their main one. Additional-only categories
 * are added by staff on site and are never offered where a main category is
 * chosen. Lists of all categories (filters, statistics, scoring) do not use
 * this.
 */
export function mainCategories<T extends { additionalOnly?: boolean }>(
  categories: readonly T[],
): T[] {
  return categories.filter((c) => !c.additionalOnly);
}

/**
 * Whether a form offers the main category: only for students. Someone who
 * already holds one (an old value, or a student being turned into another role)
 * still sees it, so it can be cleared; the server refuses the role change
 * until it is.
 */
export function offersMainCategory(
  role: string | null | undefined,
  currentCategoryId: string | null | undefined,
): boolean {
  return role === "student" || Boolean(currentCategoryId);
}

/** Where a non-student's category goes instead. */
export const NON_STUDENT_CATEGORY_HINT =
  "Основна категория имат само учениците. Категорията на този участник се добавя от „Допълнителни категории“ на картата му.";

/**
 * „Скрий от публичните данни“ after „Само допълнителна“ is changed: ticking
 * also ticks it by default (an additional category is hidden until staff decide
 * otherwise); unticking leaves it as the person set it.
 */
export function hiddenAfterAdditionalOnly(
  additionalOnly: boolean,
  hiddenFromPublic: boolean,
): boolean {
  return additionalOnly ? true : hiddenFromPublic;
}
