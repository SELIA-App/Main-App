import type {
  CreateSchoolInput,
  CreateSchoolTypeInput,
  School,
  SchoolType,
} from "../../entities/school";
import type { GenericRepository } from "./generic-repository";

export interface SchoolTypeRepository
  extends GenericRepository<SchoolType, CreateSchoolTypeInput> {
  findByName(name: string): Promise<SchoolType | null>;
}

export interface SchoolCity {
  settlement: string;
  region: string;
}

export interface SchoolRepository
  extends GenericRepository<School, CreateSchoolInput> {
  listByRegion(region: string): Promise<School[]>;
  listByCity(settlement: string): Promise<School[]>;
  /** Distinct { settlement, region } pairs, ordered by settlement. */
  listCities(): Promise<SchoolCity[]>;
}
