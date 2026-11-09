import {
  DomainError,
  toCategoryLabelView,
  type CategoryLabel,
  type CategoryLabelRepository,
  type CategoryLabelView,
  type CategoryRepository,
  type LabelsById,
  type ParticipationRepository,
  type SetCategoryLabelsBody,
} from "../../core";

/** The submitted list breaks a rule: a duplicate name, or an id that is not this category's. */
export class InvalidCategoryLabelsError extends DomainError {
  readonly status = 400 as const;
}

/** A label that participants have chosen cannot be removed. */
export class CategoryLabelInUseError extends DomainError {
  readonly status = 409 as const;
  constructor(labelName: string) {
    super(
      `Етикет „${labelName}“ е избран от участници и не може да бъде премахнат`,
    );
  }
}

interface Dependencies {
  categoryRepository: Pick<CategoryRepository, "get">;
  categoryLabelRepository: CategoryLabelRepository;
  participationRepository: Pick<ParticipationRepository, "getAll">;
}

const sameName = (name: string) => name.trim().toLocaleLowerCase("bg");

/**
 * Saves a category's whole list of labels („Етикети“): renames, adds, reorders
 * and removes in one go, matching existing labels by id. The order of the list
 * is the shown order. Names are unique within the category. A label that some
 * participation has chosen cannot be removed (409), because the choice would be
 * lost. Null when the category does not exist. Run it in a serializable unit
 * of work: the in-use check and the removal must not race a registration.
 */
export async function setCategoryLabelsFn(
  payload: { categoryId: string; input: SetCategoryLabelsBody },
  dependencies: Dependencies,
): Promise<CategoryLabelView[] | null> {
  const { categoryRepository, categoryLabelRepository } = dependencies;
  const category = await categoryRepository.get(payload.categoryId);
  if (!category) return null;

  const wanted = payload.input.labels.map((label, index) => ({
    id: label.id,
    name: label.name.trim(),
    sortOrder: index,
  }));
  const existing = await categoryLabelRepository.listByCategory(category.id);
  const existingById = new Map(existing.map((label) => [label.id, label]));

  const names = new Set<string>();
  const ids = new Set<string>();
  for (const label of wanted) {
    if (!label.name) {
      throw new InvalidCategoryLabelsError("Името на етикета е задължително");
    }
    if (names.has(sameName(label.name))) {
      throw new InvalidCategoryLabelsError(
        `Етикетът „${label.name}“ се повтаря. Имената в една категория трябва да са различни`,
      );
    }
    names.add(sameName(label.name));
    if (label.id) {
      if (!existingById.has(label.id) || ids.has(label.id)) {
        throw new InvalidCategoryLabelsError(
          "Списъкът с етикети не съвпада с етикетите на категорията. Заредете я отново",
        );
      }
      ids.add(label.id);
    }
  }

  const removed = existing.filter((label) => !ids.has(label.id));
  if (removed.length > 0) {
    const inUse = await dependencies.participationRepository.getAll({
      constraints: [
        {
          field: "categoryLabelId",
          operator: "in",
          value: removed.map((label) => label.id),
        },
      ],
    });
    const used = removed.find((label) =>
      inUse.some((p) => p.categoryLabelId === label.id),
    );
    if (used) throw new CategoryLabelInUseError(used.name);
  }
  for (const label of removed) await categoryLabelRepository.delete(label.id);

  const kept = wanted.flatMap((label) => {
    const current = label.id ? existingById.get(label.id) : undefined;
    return current ? [{ current, ...label }] : [];
  });
  // A rename onto a name another kept label still has (a swap) would trip the
  // unique index half-way: park such labels under a name no one can type.
  const currentNames = new Set(kept.map((k) => sameName(k.current.name)));
  for (const k of kept) {
    if (k.current.name !== k.name && currentNames.has(sameName(k.name))) {
      await categoryLabelRepository.update(k.current.id, { name: `~${k.current.id}` });
    }
  }
  for (const k of kept) {
    const changes: Partial<CategoryLabel> = {};
    if (k.current.name !== k.name) changes.name = k.name;
    if (k.current.sortOrder !== k.sortOrder) changes.sortOrder = k.sortOrder;
    if (Object.keys(changes).length > 0) {
      await categoryLabelRepository.update(k.current.id, changes);
    }
  }
  for (const label of wanted.filter((l) => !l.id)) {
    await categoryLabelRepository.create({
      categoryId: category.id,
      name: label.name,
      sortOrder: label.sortOrder,
    });
  }

  return (await categoryLabelRepository.listByCategory(category.id)).map(
    toCategoryLabelView,
  );
}

/**
 * Gives `target` the labels of `source`, matched by name: a label the target
 * already has keeps its id (so participants' choices stay) and takes the
 * source's position, a missing one is added. A target label the source lacks
 * is removed unless some participation has chosen it, in which case it stays
 * (after the others). Returns the number of labels added.
 */
export async function copyCategoryLabelsFn(
  payload: { sourceCategoryId: string; targetCategoryId: string },
  dependencies: Pick<Dependencies, "categoryLabelRepository" | "participationRepository">,
): Promise<number> {
  const { categoryLabelRepository } = dependencies;
  const [source, target] = await Promise.all([
    categoryLabelRepository.listByCategory(payload.sourceCategoryId),
    categoryLabelRepository.listByCategory(payload.targetCategoryId),
  ]);
  if (source.length === 0 && target.length === 0) return 0;

  const targetByName = new Map(target.map((label) => [label.name, label]));
  const matched = new Set<string>();
  let added = 0;
  for (const [index, label] of source.entries()) {
    const existing = targetByName.get(label.name);
    if (existing) {
      matched.add(existing.id);
      if (existing.sortOrder !== index) {
        await categoryLabelRepository.update(existing.id, { sortOrder: index });
      }
    } else {
      await categoryLabelRepository.create({
        categoryId: payload.targetCategoryId,
        name: label.name,
        sortOrder: index,
      });
      added++;
    }
  }

  const leftover = target.filter((label) => !matched.has(label.id));
  if (leftover.length === 0) return added;
  const inUse = await dependencies.participationRepository.getAll({
    constraints: [
      {
        field: "categoryLabelId",
        operator: "in",
        value: leftover.map((label) => label.id),
      },
    ],
  });
  const used = new Set(inUse.map((p) => p.categoryLabelId));
  let position = source.length;
  for (const label of leftover) {
    if (used.has(label.id)) {
      if (label.sortOrder !== position) {
        await categoryLabelRepository.update(label.id, { sortOrder: position });
      }
      position++;
    } else {
      await categoryLabelRepository.delete(label.id);
    }
  }
  return added;
}

/**
 * The labels the registrations' participations have chosen, by id: one batched
 * read of just those (none when nobody chose one).
 */
export async function loadChosenLabelsFn(
  registrations: { participations: { categoryLabelId: string | null }[] }[],
  dependencies: { categoryLabelRepository: Pick<CategoryLabelRepository, "listByIds"> },
): Promise<LabelsById> {
  const ids = new Set<string>();
  for (const registration of registrations) {
    for (const p of registration.participations) {
      if (p.categoryLabelId) ids.add(p.categoryLabelId);
    }
  }
  if (ids.size === 0) return new Map();
  const labels = await dependencies.categoryLabelRepository.listByIds([...ids]);
  return new Map(
    labels.map((label) => [label.id, { categoryId: label.categoryId, name: label.name }]),
  );
}
