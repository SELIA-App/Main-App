import type {
  CategoryLabel,
  CategoryLabelRepository,
  Participation,
} from "../../src/core";

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

/** A label row; `id` doubles as the name unless given. */
export function labelRow(
  categoryId: string,
  name: string,
  fields: Partial<CategoryLabel> = {},
): CategoryLabel {
  return {
    id: `label-${categoryId}-${name}`,
    categoryId,
    name,
    sortOrder: 0,
    createdAt: EPOCH,
    updatedAt: EPOCH,
    ...fields,
  };
}

const bySort = (a: CategoryLabel, b: CategoryLabel) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "bg");

/** An in-memory label repository over `rows` (mutated in place by writes). */
export function fakeCategoryLabelRepository(
  rows: CategoryLabel[] = [],
): CategoryLabelRepository & { rows: CategoryLabel[] } {
  let next = 1;
  const matches = (
    row: CategoryLabel,
    constraints: { field: string; operator: string; value: unknown }[] = [],
  ) =>
    constraints.every(({ field, operator, value }) => {
      const actual = (row as unknown as Record<string, unknown>)[field];
      return operator === "in"
        ? (value as unknown[]).includes(actual)
        : actual === value;
    });
  const repository: CategoryLabelRepository & { rows: CategoryLabel[] } = {
    rows,
    get: async (id) => rows.find((r) => r.id === id) ?? null,
    findOne: async (constraints) => rows.find((r) => matches(r, constraints)) ?? null,
    getAll: async (options) =>
      rows.filter((r) => matches(r, options?.constraints)),
    create: async (data) => {
      const row: CategoryLabel = {
        ...data,
        id: `new-label-${next++}`,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      };
      if (rows.some((r) => r.categoryId === row.categoryId && r.name === row.name)) {
        throw new Error("category_labels_category_name_unique");
      }
      rows.push(row);
      return row;
    },
    update: async (id, data) => {
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      if (
        data.name !== undefined &&
        rows.some(
          (r) => r.id !== id && r.categoryId === row.categoryId && r.name === data.name,
        )
      ) {
        throw new Error("category_labels_category_name_unique");
      }
      return Object.assign(row, data);
    },
    delete: async (id) => {
      const at = rows.findIndex((r) => r.id === id);
      if (at >= 0) rows.splice(at, 1);
    },
    listByCategory: async (categoryId) =>
      rows.filter((r) => r.categoryId === categoryId).sort(bySort),
    listByCategories: async (ids) =>
      rows.filter((r) => ids.includes(r.categoryId)).sort(bySort),
    listByIds: async (ids) => rows.filter((r) => ids.includes(r.id)).sort(bySort),
  };
  return repository;
}

/** A participation repository's `getAll` over fixed rows, answering the label-in-use query. */
export function participationsUsing(
  participations: Pick<Participation, "categoryLabelId">[],
) {
  return {
    getAll: async (options?: {
      constraints?: { field: string; operator: string; value: unknown }[];
    }) => {
      const ids =
        (options?.constraints?.find((c) => c.field === "categoryLabelId")
          ?.value as string[] | undefined) ?? [];
      return participations.filter(
        (p) => p.categoryLabelId && ids.includes(p.categoryLabelId),
      ) as Participation[];
    },
  };
}

/** No category has labels. */
export const noLabels = fakeCategoryLabelRepository([]);
