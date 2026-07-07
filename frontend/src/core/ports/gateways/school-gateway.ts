import type { SchoolCityDto, SchoolDto } from "../../entities";

export interface SchoolGateway {
  list(region?: string): Promise<SchoolDto[]>;
  listByCity(city: string): Promise<SchoolDto[]>;
  listCities(): Promise<SchoolCityDto[]>;
}
