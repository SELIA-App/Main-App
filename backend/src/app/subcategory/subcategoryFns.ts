import {
  DomainError,
  type CreateSubcategoryInput,
  type ParticipationRepository,
  type RegistrationRepository,
  type Subcategory,
  type SubcategoryRepository,
  type UpdateSubcategoryBody,
} from "../../core";

export class SubcategoryHasRegistrationsError extends DomainError {
  readonly status = 409 as const;

  constructor(
    message = "Възрастовата група има регистрирани участници и не може да бъде изтрита",
  ) {
    super(message);
  }
}

interface Dependencies {
  subcategoryRepository: SubcategoryRepository;
}

export function listSubcategoriesByCategoryFn(
  payload: { categoryId: string },
  dependencies: Dependencies,
): Promise<Subcategory[]> {
  return dependencies.subcategoryRepository.listByCategory(payload.categoryId);
}

export function createSubcategoryFn(
  input: CreateSubcategoryInput,
  dependencies: Dependencies,
): Promise<Subcategory> {
  return dependencies.subcategoryRepository.create(input);
}

export async function updateSubcategoryFn(
  payload: { id: string; input: UpdateSubcategoryBody },
  dependencies: {
    subcategoryRepository: SubcategoryRepository;
    registrationRepository?: Pick<RegistrationRepository, "getAll">;
    participationRepository?: Pick<ParticipationRepository, "getAll">;
  },
): Promise<Subcategory | null> {
  const current = await dependencies.subcategoryRepository.get(payload.id);
  if (!current) return null;

  // Validate grade boundaries against existing registrations
  if (
    dependencies.registrationRepository &&
    dependencies.participationRepository &&
    (payload.input.minGrade !== undefined || payload.input.maxGrade !== undefined)
  ) {
    const newMin =
      payload.input.minGrade !== undefined
        ? payload.input.minGrade
        : current.minGrade;
    const newMax =
      payload.input.maxGrade !== undefined
        ? payload.input.maxGrade
        : current.maxGrade;

    const participations = await dependencies.participationRepository.getAll({
      constraints: [{ field: "subcategoryId", operator: "eq", value: payload.id }],
    });
    // Only the grades are needed, so the registrations are read light.
    const registrations =
      participations.length === 0
        ? []
        : await dependencies.registrationRepository.getAll({
            constraints: [
              {
                field: "id",
                operator: "in",
                value: participations.map((p) => p.registrationId),
              },
            ],
            columns: ["id", "grade"],
          });

    if (registrations.length > 0) {
      for (const reg of registrations) {
        if (reg.grade !== null && reg.grade !== undefined) {
          if (
            (newMin !== null && reg.grade < newMin) ||
            (newMax !== null && reg.grade > newMax)
          ) {
            throw new SubcategoryHasRegistrationsError(
              `Не може да промените диапазона на класовете, тъй като има регистрирани участници от ${reg.grade}. клас`,
            );
          }
        }
      }
    }
  }

  return dependencies.subcategoryRepository.update(payload.id, payload.input);
}

export async function deleteSubcategoryFn(
  payload: { id: string },
  dependencies: {
    subcategoryRepository: SubcategoryRepository;
    participationRepository: Pick<ParticipationRepository, "getAll">;
  },
): Promise<void> {
  const participations = await dependencies.participationRepository.getAll({
    constraints: [{ field: "subcategoryId", operator: "eq", value: payload.id }],
  });
  if (participations.length > 0) {
    throw new SubcategoryHasRegistrationsError();
  }

  await dependencies.subcategoryRepository.delete(payload.id);
}

