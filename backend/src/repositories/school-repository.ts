import type {
  CreateSchoolInput,
  CreateSchoolTypeInput,
  DatabaseService,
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
        constraints: [{ field: "region", operator: "eq", value: region }],
        orderBy: { field: "fullName", direction: "asc" },
      });
    },
    listByCity(settlement: string) {
      return base.getAll({
        constraints: [{ field: "settlement", operator: "eq", value: settlement }],
        orderBy: { field: "fullName", direction: "asc" },
      });
    },
    async listCities() {
      const all = await base.getAll({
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
  };
}
