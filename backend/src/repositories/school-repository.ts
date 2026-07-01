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
  };
}
