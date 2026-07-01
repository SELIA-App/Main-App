import type { School, SchoolRepository } from "../../core";

interface Payload {
  region?: string;
}

interface Dependencies {
  schoolRepository: SchoolRepository;
}

export async function listSchoolsFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<School[]> {
  if (payload.region) {
    return dependencies.schoolRepository.listByRegion(payload.region);
  }
  return dependencies.schoolRepository.getAll({
    orderBy: { field: "fullName", direction: "asc" },
  });
}
