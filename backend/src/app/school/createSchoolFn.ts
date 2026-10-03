import type {
  CreateSchoolInput,
  School,
  SchoolRepository,
  SchoolTypeRepository,
} from "../../core";
import {
  SchoolInstidTakenError,
  SchoolTypeNotFoundError,
} from "./schoolErrors";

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

  const sameInstid = await dependencies.schoolRepository.findOne([
    { field: "instid", operator: "eq", value: input.instid },
  ]);
  if (sameInstid) {
    throw new SchoolInstidTakenError();
  }

  return dependencies.schoolRepository.create({
    instid: input.instid,
    fullName: input.fullName,
    shortName: input.shortName ?? null,
    region: input.region,
    settlement: input.settlement,
    ownership: input.ownership,
    operationStatus: input.operationStatus ?? "active",
    typeId: input.typeId,
  });
}
