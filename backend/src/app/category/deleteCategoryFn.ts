import {
  DomainError,
  type CategoryRepository,
  type ParticipationRepository,
} from "../../core";

export class CategoryHasRegistrationsError extends DomainError {
  readonly status = 409 as const;

  constructor(
    message = "Категорията има регистрирани участници и не може да бъде изтрита",
  ) {
    super(message);
  }
}

interface Dependencies {
  categoryRepository: CategoryRepository;
  participationRepository: Pick<ParticipationRepository, "getAll">;
}

export async function deleteCategoryFn(
  payload: { id: string },
  dependencies: Dependencies,
): Promise<void> {
  // Cancelled registrations count too: their participations keep the category.
  const participations = await dependencies.participationRepository.getAll({
    constraints: [{ field: "categoryId", operator: "eq", value: payload.id }],
  });
  if (participations.length > 0) {
    throw new CategoryHasRegistrationsError();
  }

  await dependencies.categoryRepository.delete(payload.id);
}

