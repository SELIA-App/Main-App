import type {
  CreateSchoolInput,
  School,
  SchoolOperationStatus,
} from "../../entities/school";
import type { GenericRepository } from "./generic-repository";

export interface SchoolCity {
  settlement: string;
  region: string;
}

export interface ListSchoolsFilter {
  region?: string;
  city?: string;
  /** Exact school type, e.g. „профилирана гимназия“. */
  type?: string;
  search?: string;
  status?: SchoolOperationStatus | "all";
}

export interface SchoolRepository extends GenericRepository<
  School,
  CreateSchoolInput
> {
  listByRegion(region: string): Promise<School[]>;
  listByCity(settlement: string): Promise<School[]>;
  /** Distinct { settlement, region } pairs, ordered by settlement. */
  listCities(): Promise<SchoolCity[]>;
  /** Distinct school types in use, ordered alphabetically. */
  listTypes(): Promise<string[]>;
  /** Search and filter schools */
  searchSchools(filter: ListSchoolsFilter): Promise<School[]>;
}
