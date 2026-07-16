import type { SchoolGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createSchoolGateway(api: ApiClient): SchoolGateway {
  return {
    async list(region) {
      return (
        await unwrap(
          api.schools.$get({ query: region ? { region } : {} }),
        )
      ).schools;
    },
    async listByCity(city) {
      return (await unwrap(api.schools.$get({ query: { city } }))).schools;
    },
    async listCities() {
      return (await unwrap(api.schools.cities.$get())).cities;
    },
  };
}
