import {
  toCategoryLabelView,
  type Category,
  type CategoryLabelRepository,
  type CategoryWithCriteria,
  type CriterionRepository,
} from "@/core";

/** The categories with their criteria and labels: two batched reads, whatever their number. */
export async function loadCriteriaForCategoriesFn(
  categories: Category[],
  dependencies: {
    criterionRepository: CriterionRepository;
    categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategories">;
  },
): Promise<CategoryWithCriteria[]> {
  const ids = categories.map((c) => c.id);
  const [criteria, labels] = await Promise.all([
    dependencies.criterionRepository.getAll({
      constraints: [{ field: "categoryId", operator: "in", value: ids }],
    }),
    dependencies.categoryLabelRepository.listByCategories(ids),
  ]);

  return categories.map((category) => ({
    ...category,
    criteria: criteria.filter(crit => crit.categoryId === category.id).map(crit => ({
      label: crit.name,
      maxPoints: crit.maxPoints,
      computed: crit.isAutomatic,
      phaseId: crit.phaseId
    })),
    labels: labels
      .filter((label) => label.categoryId === category.id)
      .map(toCategoryLabelView),
  }));
}
