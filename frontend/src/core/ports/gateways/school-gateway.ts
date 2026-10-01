import type {
  CreateSchoolDto,
  ListSchoolsQuery,
  SchoolCityDto,
  SchoolDto,
  SchoolTypeDto,
  UpdateSchoolDto,
} from "../../entities";

export interface SchoolGateway {
  list(query?: ListSchoolsQuery | string): Promise<SchoolDto[]>;
  listByCity(city: string): Promise<SchoolDto[]>;
  listCities(): Promise<SchoolCityDto[]>;
  listTypes(): Promise<SchoolTypeDto[]>;
  create(input: CreateSchoolDto): Promise<SchoolDto>;
  update(id: string, input: UpdateSchoolDto): Promise<SchoolDto>;
}
