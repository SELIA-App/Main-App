import type {
  School,
  SchoolRepository,
  SchoolTypeRepository,
  UpdateSchoolInput,
} from "../../core";
import {
  SchoolInstidTakenError,
  SchoolTypeNotFoundError,
} from "./schoolErrors";

interface Payload {
  id: string;
  input: UpdateSchoolInput;
}

interface Dependencies {
  schoolRepository: SchoolRepository;
  schoolTypeRepository: SchoolTypeRepository;
}

export async function updateSchoolFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<School | null> {
  const existing = await dependencies.schoolRepository.get(payload.id);
  if (!existing) {
    return null;
  }

  if (payload.input.typeId !== undefined) {
    const type = await dependencies.schoolTypeRepository.get(
      payload.input.typeId,
    );
    if (!type) {
      throw new SchoolTypeNotFoundError();
    }
  }

  if (
    payload.input.instid !== undefined &&
    payload.input.instid !== existing.instid
  ) {
    const sameInstid = await dependencies.schoolRepository.findOne([
      { field: "instid", operator: "eq", value: payload.input.instid },
    ]);
    if (sameInstid) {
      throw new SchoolInstidTakenError();
    }
  }

  const updateData: Partial<School> = {};
  if (payload.input.instid !== undefined)
    updateData.instid = payload.input.instid;
  if (payload.input.fullName !== undefined)
    updateData.fullName = payload.input.fullName;
  if (payload.input.shortName !== undefined)
    updateData.shortName = payload.input.shortName;
  if (payload.input.region !== undefined)
    updateData.region = payload.input.region;
  if (payload.input.settlement !== undefined)
    updateData.settlement = payload.input.settlement;
  if (payload.input.ownership !== undefined)
    updateData.ownership = payload.input.ownership;
  if (payload.input.operationStatus !== undefined)
    updateData.operationStatus = payload.input.operationStatus;
  if (payload.input.typeId !== undefined)
    updateData.typeId = payload.input.typeId;

  return dependencies.schoolRepository.update(payload.id, updateData);
}
