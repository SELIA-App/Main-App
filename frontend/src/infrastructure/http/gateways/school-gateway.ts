import type { SchoolGateway } from "@/core/ports";
import type { CreateSchoolDto, UpdateSchoolDto } from "@/core/entities";
import { type ApiClient, unwrap } from "../apiClient";

export function createSchoolGateway(api: ApiClient): SchoolGateway {
  return {
    async list(query) {
      let q: {
        region?: string;
        city?: string;
        type?: string;
        search?: string;
        status?: "active" | "temporarily_inactive" | "inactive" | "all";
      } = {};
      if (typeof query === "string") {
        q = { region: query };
      } else if (query) {
        q = {
          region: query.region,
          city: query.city,
          type: query.type,
          search: query.search,
          status: query.status,
        };
      }
      return (await unwrap(api.schools.$get({ query: q }))).schools;
    },
    async listByCity(city, includeId) {
      return (await unwrap(api.schools.$get({ query: { city, includeId } })))
        .schools;
    },
    async listCities() {
      return (await unwrap(api.schools.cities.$get())).cities;
    },
    async listTypes() {
      return (await unwrap(api.schools.types.$get())).types;
    },
    async create(input: CreateSchoolDto) {
      return (
        await unwrap(
          api.schools.$post({
            json: {
              ...input,
              shortName: input.shortName ?? null,
            },
          }),
        )
      ).school;
    },
    async update(id: string, input: UpdateSchoolDto) {
      return (
        await unwrap(
          api.schools[":id"].$patch({
            param: { id },
            json: input,
          }),
        )
      ).school;
    },
  };
}
