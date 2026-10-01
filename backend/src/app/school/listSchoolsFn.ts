import type { ListSchoolsFilter, School, SchoolRepository } from "../../core";

interface Dependencies {
  schoolRepository: SchoolRepository;
}

export async function listSchoolsFn(
  payload: ListSchoolsFilter,
  dependencies: Dependencies,
): Promise<School[]> {
  // Public school selectors should only expose active entries by default;
  // administrative callers can explicitly request all statuses.
  const filter: ListSchoolsFilter = {
    ...payload,
    status: payload.status ?? "active",
  };

  return dependencies.schoolRepository.searchSchools(filter);
}
