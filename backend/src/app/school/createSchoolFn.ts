import type {
  CreateSchoolInput,
  School,
  SchoolRepository,
  SchoolTypeRepository,
} from "../../core";
import { SchoolTypeNotFoundError } from "./schoolErrors";

interface Dependencies {
  schoolRepository: SchoolRepository;
  schoolTypeRepository: SchoolTypeRepository;
}

export async function createSchoolFn(
  input: CreateSchoolInput,
  dependencies: Dependencies,
): Promise<School> {
  const type = await dependencies.schoolTypeRepository.get(input.typeId);
  if (!type) {
    throw new SchoolTypeNotFoundError();
  }

  return dependencies.schoolRepository.create({
    fullName: input.fullName,
    shortName: input.shortName ?? null,
    region: input.region,
    settlement: input.settlement,
    ownership: input.ownership,
    operationStatus: input.operationStatus ?? "active",
    typeId: input.typeId,
  });
}
