import type { ListSchoolsFilter, School, SchoolRepository } from "../../core";

interface Dependencies {
  schoolRepository: SchoolRepository;
}

interface Payload extends ListSchoolsFilter {
  /**
   * A school to return even if the filters (e.g. status) exclude it — the
   * caller's currently selected school, which may since have been closed.
   */
  includeId?: string;
}

export async function listSchoolsFn(
  { includeId, ...payload }: Payload,
  dependencies: Dependencies,
): Promise<School[]> {
  // Public school selectors should only expose active entries by default;
  // administrative callers can explicitly request all statuses.
  const filter: ListSchoolsFilter = {
    ...payload,
    status: payload.status ?? "active",
  };

  const schools = await dependencies.schoolRepository.searchSchools(filter);
  if (includeId && !schools.some((school) => school.id === includeId)) {
    const included = await dependencies.schoolRepository.get(includeId);
    if (included) schools.push(included);
  }
  return schools;
}
