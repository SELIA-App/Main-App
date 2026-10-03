import type { CreateSchoolInput, School, SchoolRepository } from "../../core";
import { SchoolInstidTakenError } from "./schoolErrors";

interface Dependencies {
  schoolRepository: SchoolRepository;
}

export async function createSchoolFn(
  input: CreateSchoolInput,
  dependencies: Dependencies,
): Promise<School> {
  const sameInstid = await dependencies.schoolRepository.findOne([
    { field: "instid", operator: "eq", value: input.instid },
  ]);
  if (sameInstid) {
    throw new SchoolInstidTakenError();
  }

  return dependencies.schoolRepository.create({
    instid: input.instid,
    eik: input.eik ?? null,
    fullName: input.fullName,
    shortName: input.shortName ?? null,
    region: input.region,
    settlement: input.settlement,
    ownership: input.ownership,
    operationStatus: input.operationStatus ?? "active",
    type: input.type,
    registeredAddress: input.registeredAddress ?? null,
    activityAddress: input.activityAddress ?? null,
  });
}
