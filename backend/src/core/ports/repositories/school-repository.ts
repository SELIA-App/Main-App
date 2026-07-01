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

export interface SchoolRepository
  extends GenericRepository<School, CreateSchoolInput> {
  listByRegion(region: string): Promise<School[]>;
}
