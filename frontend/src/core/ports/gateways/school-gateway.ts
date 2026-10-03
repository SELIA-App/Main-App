import type {
  CreateSchoolDto,
  ListSchoolsQuery,
  SchoolCityDto,
  SchoolDto,
  UpdateSchoolDto,
} from "../../entities";

export interface SchoolGateway {
  list(query?: ListSchoolsQuery | string): Promise<SchoolDto[]>;
  /**
   * Active schools in a city, plus `includeId` (the current selection) even if
   * it has since been closed.
   */
  listByCity(city: string, includeId?: string): Promise<SchoolDto[]>;
  listCities(): Promise<SchoolCityDto[]>;
  /** Distinct school types in use, for the admin form's suggestions. */
  listTypes(): Promise<string[]>;
  create(input: CreateSchoolDto): Promise<SchoolDto>;
  update(id: string, input: UpdateSchoolDto): Promise<SchoolDto>;
}
