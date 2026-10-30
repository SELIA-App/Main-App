import { Category, CategoryWithCriteria, CriterionRepository } from "@/core";

export async function loadCriteriaForCategoriesFn(
  categories: Category[],
  dependencies: {
    criterionRepository: CriterionRepository
  },
): Promise<CategoryWithCriteria[]> {
  const criteria = await dependencies.criterionRepository.getAll({
    constraints: [
      { field: 'categoryId', operator: 'in', value: categories.map(c => c.id) }
    ]
  });

  return categories.map(category => ({
    ...category,
    criteria: criteria.filter(crit => crit.categoryId === category.id).map(crit => ({
      label: crit.name,
      maxPoints: crit.maxPoints,
      computed: crit.isAutomatic,
      phaseId: crit.phaseId
    }))
  }));
}
