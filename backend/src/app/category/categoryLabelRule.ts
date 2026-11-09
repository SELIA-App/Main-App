import {
  DomainError,
  type Category,
  type CategoryLabel,
  type CategoryLabelRepository,
  type CategoryRepository,
} from "../../core";

/** The category has labels and none was chosen. */
export class CategoryLabelRequiredError extends DomainError {
  readonly status = 400 as const;
  constructor(categoryName: string) {
    super(`Изберете етикет за категория „${categoryName}“`);
  }
}

/** The label belongs to another category. */
export class ForeignCategoryLabelError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Избраният етикет не е от избраната категория");
  }
}

/** A label was sent for a category that has none (or for no category). */
export class CategoryHasNoLabelsError extends DomainError {
  readonly status = 400 as const;
  constructor(categoryName: string | null) {
    super(
      categoryName
        ? `Категория „${categoryName}“ няма етикети`
        : "Етикет може да се избере само заедно с категория",
    );
  }
}

/**
 * The one rule every writer of a main category runs for its label: when the
 * category has labels, one of them is required; a label of another category is
 * refused; when the category has none (or there is no category) the label
 * must be empty. `labels` are the labels of `category`.
 */
export function assertMainLabelAllowed(
  category: Pick<Category, "id" | "name"> | null | undefined,
  labels: Pick<CategoryLabel, "id" | "categoryId">[],
  labelId: string | null | undefined,
): void {
  if (!category) {
    if (labelId) throw new CategoryHasNoLabelsError(null);
    return;
  }
  const own = labels.filter((label) => label.categoryId === category.id);
  if (!labelId) {
    if (own.length > 0) throw new CategoryLabelRequiredError(category.name);
    return;
  }
  if (own.some((label) => label.id === labelId)) return;
  if (own.length === 0) throw new CategoryHasNoLabelsError(category.name);
  throw new ForeignCategoryLabelError();
}

interface LabelDependencies {
  categoryRepository: Pick<CategoryRepository, "get">;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
}

/** {@link assertMainLabelAllowed}, looking the category and its labels up by id. */
export async function assertMainLabelIdAllowedFn(
  payload: {
    categoryId: string | null | undefined;
    categoryLabelId: string | null | undefined;
  },
  dependencies: LabelDependencies,
): Promise<void> {
  const { categoryId, categoryLabelId } = payload;
  if (!categoryId) return assertMainLabelAllowed(null, [], categoryLabelId);
  const [category, labels] = await Promise.all([
    dependencies.categoryRepository.get(categoryId),
    dependencies.categoryLabelRepository.listByCategory(categoryId),
  ]);
  assertMainLabelAllowed(
    category ?? { id: categoryId, name: "" },
    labels,
    categoryLabelId,
  );
}

/**
 * The label to write on a main participation when an edit may touch its
 * category or label, validated; `undefined` when the edit touches neither, so
 * a person who registered before labels were added to their category can still
 * be edited. Changing the category clears the label unless a new one is given
 * (so a category with labels refuses an edit that does not give one).
 */
export async function resolveMainLabelChangeFn(
  current: { categoryId: string | null; categoryLabelId: string | null },
  input: {
    categoryId?: string | null;
    categoryLabelId?: string | null;
  },
  dependencies: LabelDependencies,
): Promise<string | null | undefined> {
  const categoryChanges =
    input.categoryId !== undefined && input.categoryId !== current.categoryId;
  if (!categoryChanges && input.categoryLabelId === undefined) return undefined;
  const categoryId = categoryChanges ? input.categoryId ?? null : current.categoryId;
  const labelId = input.categoryLabelId ?? null;
  await assertMainLabelIdAllowedFn(
    { categoryId, categoryLabelId: labelId },
    dependencies,
  );
  return labelId;
}
