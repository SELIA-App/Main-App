import type { School, SchoolRepository, UpdateSchoolInput } from "../../core";
import { SchoolInstidTakenError } from "./schoolErrors";

interface Payload {
  id: string;
  input: UpdateSchoolInput;
}

interface Dependencies {
  schoolRepository: SchoolRepository;
}

export async function updateSchoolFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<School | null> {
  const existing = await dependencies.schoolRepository.get(payload.id);
  if (!existing) {
    return null;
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
  if (payload.input.eik !== undefined) updateData.eik = payload.input.eik;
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
  if (payload.input.type !== undefined) updateData.type = payload.input.type;
  if (payload.input.registeredAddress !== undefined)
    updateData.registeredAddress = payload.input.registeredAddress;
  if (payload.input.activityAddress !== undefined)
    updateData.activityAddress = payload.input.activityAddress;

  return dependencies.schoolRepository.update(payload.id, updateData);
}
