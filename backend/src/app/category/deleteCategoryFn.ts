import {
  DomainError,
  type CategoryRepository,
  type RegistrationRepository,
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
  registrationRepository: RegistrationRepository;
}

export async function deleteCategoryFn(
  payload: { id: string },
  dependencies: Dependencies,
): Promise<void> {
  const registrations = await dependencies.registrationRepository.getAll({
    constraints: [{ field: "categoryId", operator: "eq", value: payload.id }],
  });
  if (registrations.length > 0) {
    throw new CategoryHasRegistrationsError();
  }

  await dependencies.categoryRepository.delete(payload.id);
}

