import type { SchoolType, SchoolTypeRepository } from "../../core";

interface Dependencies {
  schoolTypeRepository: SchoolTypeRepository;
}

export function listSchoolTypesFn(
  dependencies: Dependencies,
): Promise<SchoolType[]> {
  return dependencies.schoolTypeRepository.getAll({
    orderBy: { field: "name", direction: "asc" },
  });
}
