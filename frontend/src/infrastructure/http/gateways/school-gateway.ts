import type { SchoolCityDto, SchoolDto } from "@/core/entities";
import type { SchoolGateway } from "@/core/ports";
import type { ApiClient } from "../apiClient";
import { apiRoutes } from "../routes";

export function createSchoolGateway(api: ApiClient): SchoolGateway {
  const routes = apiRoutes.schools;
  return {
    async list(region) {
      const path = region ? routes.byRegion(region) : routes.list;
      return (await api.get<{ schools: SchoolDto[] }>(path)).schools;
    },
    async listByCity(city) {
      return (await api.get<{ schools: SchoolDto[] }>(routes.byCity(city)))
        .schools;
    },
    async listCities() {
      return (await api.get<{ cities: SchoolCityDto[] }>(routes.cities)).cities;
    },
  };
}
