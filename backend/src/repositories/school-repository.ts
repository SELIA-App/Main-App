import type {
  CreateSchoolInput,
  CreateSchoolTypeInput,
  DatabaseService,
  ListSchoolsFilter,
  QueryConstraint,
  School,
  SchoolRepository,
  SchoolType,
  SchoolTypeRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getSchoolTypeRepository(
  databaseService: DatabaseService,
): SchoolTypeRepository {
  const base = getGenericRepository<SchoolType, CreateSchoolTypeInput>(
    DatabaseTable.SCHOOL_TYPES,
    databaseService,
  );

  return {
    ...base,
    findByName(name: string) {
      return base.findOne([{ field: "name", operator: "eq", value: name }]);
    },
  };
}

export function getSchoolRepository(
  databaseService: DatabaseService,
): SchoolRepository {
  const base = getGenericRepository<School, CreateSchoolInput>(
    DatabaseTable.SCHOOLS,
    databaseService,
  );

  return {
    ...base,
    listByRegion(region: string) {
      return base.getAll({
        constraints: [
          { field: "region", operator: "eq", value: region },
          { field: "operationStatus", operator: "eq", value: "active" },
        ],
        orderBy: { field: "fullName", direction: "asc" },
      });
    },
    listByCity(settlement: string) {
      return base.getAll({
        constraints: [
          { field: "settlement", operator: "eq", value: settlement },
          { field: "operationStatus", operator: "eq", value: "active" },
        ],
        orderBy: { field: "fullName", direction: "asc" },
      });
    },
    async listCities() {
      const all = await base.getAll({
        constraints: [
          { field: "operationStatus", operator: "eq", value: "active" },
        ],
        orderBy: { field: "settlement", direction: "asc" },
      });
      const byCity = new Map<string, string>();
      for (const school of all) {
        if (!byCity.has(school.settlement)) {
          byCity.set(school.settlement, school.region);
        }
      }
      return Array.from(byCity, ([settlement, region]) => ({
        settlement,
        region,
      }));
    },
    async searchSchools(filter: ListSchoolsFilter) {
      const constraints: QueryConstraint[] = [];
      if (filter.region) {
        constraints.push({
          field: "region",
          operator: "eq",
          value: filter.region,
        });
      }
      if (filter.city) {
        constraints.push({
          field: "settlement",
          operator: "eq",
          value: filter.city,
        });
      }
      if (filter.status && filter.status !== "all") {
        constraints.push({
          field: "operationStatus",
          operator: "eq",
          value: filter.status,
        });
      }

      let schools = await base.getAll({
        constraints: constraints.length > 0 ? constraints : undefined,
        orderBy: { field: "fullName", direction: "asc" },
      });

      if (filter.search) {
        const q = filter.search.trim().toLowerCase();
        schools = schools.filter(
          (s) =>
            (s.instid !== null && String(s.instid) === q) ||
            s.fullName.toLowerCase().includes(q) ||
            (s.shortName && s.shortName.toLowerCase().includes(q)) ||
            s.settlement.toLowerCase().includes(q) ||
            s.region.toLowerCase().includes(q),
        );
      }

      return schools;
    },
  };
}
